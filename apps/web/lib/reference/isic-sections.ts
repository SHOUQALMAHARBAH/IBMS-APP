import type { TranslationKey } from '../i18n/translations';

/*
 * THE ECONOMIC-ACTIVITY SECTIONS A PROSPECT'S SECTOR IS PICKED FROM — owner decision 195 ruling 5:
 * *«every field whose value is known becomes a searchable pick-list, its values written by the
 * engineer from official sources»*.
 *
 * ## THE SOURCE IS ISIC Rev.4, AND THE FIELD ITSELF SAID SO
 *
 * `prosnIndustryPlaceholder` has shipped as «مثال: الصناعات التحويلية» / «e.g. Manufacturing» since
 * the prospect form was built — and «Manufacturing» is ISIC section C, by name. So the domain was
 * not inferred: the screen's own example names the classification it wanted, and this file supplies
 * the other twenty.
 *
 * ISIC (the UN's International Standard Industrial Classification of All Economic Activities,
 * Revision 4) is the classification Jordan's own statistics are published under, which is why it is
 * the right register for a Jordanian broker classifying a prospect rather than an invented list of
 * trade names. Its twenty-one SECTIONS are the top level — A to U — and they are stable: a section
 * is not added without a revision of the standard.
 *
 * ## ⛔ SECTIONS AND NOT DIVISIONS, WHICH IS A DELIBERATE GRAIN
 *
 * ISIC goes four levels deep (section → division → group → class, 419 classes). A broker recording
 * «which sector is this company in» for a needs assessment is answering at the top level, and 419
 * options in a picker is a worse field than free text. ⟶ If a division-level answer is ever needed,
 * it is a SECOND list under the chosen section and not a longer one.
 *
 * ## ⚠️ THE CODE LETTER IS THE `detail`, AND IT IS SEARCHED
 *
 * `PickList` searches the detail line as well as the label, so a reader who knows the office files
 * things under «K» finds financial activities by typing it. ⛔ And the code is NOT the stored value:
 * `Prospect.sector` is a `String` that already holds free text on existing rows, so storing «K»
 * would make the old rows and the new ones two different kinds of thing in one column.
 *
 * ## ⛔ NOTHING IS MIGRATED AND THE COLUMN IS UNCHANGED
 *
 * `CreateProspectDto.sector` is `@IsString() @Length(1, 200)` and stays so — measured. This is a
 * narrowing of what the SCREEN offers, not of what the api accepts, so every row already recorded
 * keeps rendering exactly as it was entered.
 */
export interface IsicSection {
  /** The ISIC section letter. Shown as the option's detail line and searched. */
  code: string;
  /** The stored value — the section's own name, because the column holds names. */
  value: string;
  labelKey: TranslationKey;
}

export const ISIC_SECTIONS: readonly IsicSection[] = [
  { code: 'A', value: 'Agriculture, forestry and fishing', labelKey: 'isicA' },
  { code: 'B', value: 'Mining and quarrying', labelKey: 'isicB' },
  { code: 'C', value: 'Manufacturing', labelKey: 'isicC' },
  {
    code: 'D',
    value: 'Electricity, gas, steam and air conditioning supply',
    labelKey: 'isicD',
  },
  {
    code: 'E',
    value: 'Water supply; sewerage, waste management and remediation activities',
    labelKey: 'isicE',
  },
  { code: 'F', value: 'Construction', labelKey: 'isicF' },
  {
    code: 'G',
    value: 'Wholesale and retail trade; repair of motor vehicles and motorcycles',
    labelKey: 'isicG',
  },
  { code: 'H', value: 'Transportation and storage', labelKey: 'isicH' },
  {
    code: 'I',
    value: 'Accommodation and food service activities',
    labelKey: 'isicI',
  },
  { code: 'J', value: 'Information and communication', labelKey: 'isicJ' },
  { code: 'K', value: 'Financial and insurance activities', labelKey: 'isicK' },
  { code: 'L', value: 'Real estate activities', labelKey: 'isicL' },
  {
    code: 'M',
    value: 'Professional, scientific and technical activities',
    labelKey: 'isicM',
  },
  {
    code: 'N',
    value: 'Administrative and support service activities',
    labelKey: 'isicN',
  },
  {
    code: 'O',
    value: 'Public administration and defence; compulsory social security',
    labelKey: 'isicO',
  },
  { code: 'P', value: 'Education', labelKey: 'isicP' },
  {
    code: 'Q',
    value: 'Human health and social work activities',
    labelKey: 'isicQ',
  },
  { code: 'R', value: 'Arts, entertainment and recreation', labelKey: 'isicR' },
  { code: 'S', value: 'Other service activities', labelKey: 'isicS' },
  {
    code: 'T',
    value:
      'Activities of households as employers; undifferentiated goods- and services-producing activities of households for own use',
    labelKey: 'isicT',
  },
  {
    code: 'U',
    value: 'Activities of extraterritorial organizations and bodies',
    labelKey: 'isicU',
  },
];
