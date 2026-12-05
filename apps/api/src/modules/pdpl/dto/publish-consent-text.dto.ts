import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * 🔴 OWNER DECISION 189 RULING 3 — THE OFFICE'S OWN CONSENT TEXT, IN HER THREE SECTIONS.
 *
 * «نصّ الموافقة يكتبه كل مكتب ويعدّله بأقسامه: الغرض · فئات البيانات المشمولة · الجهات التي قد
 * تُشارَك معها البيانات.»
 *
 * The privacy standard's §6.3, which she read before ruling, requires exactly those three: «نصّ
 * الموافقة يوضح بلغة واضحة الغرض، وفئات البيانات، وأي طرف ثالث تُشارَك معه».
 *
 * ## ⛔ THERE IS NO `versionNumber` ON THIS DTO, AND THAT IS HER RULING 1
 *
 * «لا كتابة يدوية لرقم الإصدار.» The server assigns it inside the publishing transaction and the
 * unique index is what guarantees it. A caller cannot supply, override or guess it.
 *
 * ## ⛔ AND THERE IS NO `id` EITHER — THIS IS ALWAYS AN INSERT
 *
 * Her ruling 3: «كل تعديل يصنع إصداراً جديداً؛ الإصدار القديم لا يُعدَّل ولا يُحذَف». So there is
 * no shape in which a caller addresses an existing version, which is why the route is a bare
 * `POST` and not a `PUT /:id`.
 */
export class PublishConsentTextDto {
  /*
   * THE ARABIC SECTIONS ARE REQUIRED. An office writing only Arabic has a complete consent text for
   * Jordanian customers; one writing only English does not, and the standard's «بلغة واضحة» is
   * about the reader.
   *
   * ⚠️ `MaxLength(4000)` PER SECTION, which is a ceiling and not a target. A consent text is prose
   * an office writes for its customers and the standard asks for clear language rather than
   * brevity — so the limit exists to stop a paste of an entire policy document into a field the
   * capture screen has to render, not to shape what she permits an office to say. ⛔ And there is
   * no MINIMUM beyond one character: what counts as enough explanation is a judgement about the
   * office's own business, and a floor the engineer invented would refuse a short true sentence
   * while admitting a long meaningless one.
   */
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  purposeAr!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  dataCategoriesAr!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  sharingPartiesAr!: string;

  /*
   * AND THE ENGLISH HALVES ARE OPTIONAL. ⛔ This is NOT the branch-name fallback: a name read in
   * the wrong script is an inconvenience, and a CONSENT text read in a script the customer does not
   * have is not consent at all — so an absent English section is reported to an English reader as
   * absent rather than filled with the Arabic.
   */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  purposeEn?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  dataCategoriesEn?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  sharingPartiesEn?: string;
}
