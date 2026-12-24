/*
 * 🔴 OWNER DECISION 175 + MODULE 6 ITEM 8 — «sums insured, named perils and extensions beside the
 * limits, picked from lists per line of insurance».
 *
 * A LIST AND NOT A BOX, because the policy check compares what was agreed with what was issued:
 * two typed spellings of «حريق» would be reported as a peril missing from the policy. So the
 * quotation stores CODES, the check compares codes, and the words below are what a person reads.
 *
 * THE ARABIC IS THE ENGINEER'S (decision 191 — the values of a pick-list are written from the
 * market's own terms and registered). Every word is in `docs/arabic-written-by-engineer.md` §٥٦
 * for the owner to strike or change.
 *
 * PER LINE: each catalogue line belongs to one FAMILY and a term names the families it applies
 * to. An office's own line, and a catalogue line outside the six families, is offered the whole
 * list — an office that insures something unusual must not be stopped by a list that did not
 * foresee it.
 */
export type CoverageFamily =
  'PROPERTY' | 'MOTOR' | 'MARINE' | 'ENGINEERING' | 'LIABILITY' | 'PERSON';

const FAMILY_OF_LINE: Readonly<Record<string, CoverageFamily>> = {
  FIRE_ALLIED_PERILS: 'PROPERTY',
  PROPERTY_ALL_RISKS: 'PROPERTY',
  BUSINESS_INTERRUPTION: 'PROPERTY',
  BURGLARY_THEFT: 'PROPERTY',
  MONEY: 'PROPERTY',
  PLATE_GLASS: 'PROPERTY',
  MOTOR_TPL_COMPULSORY: 'MOTOR',
  MOTOR_COMPREHENSIVE: 'MOTOR',
  MARINE_CARGO: 'MARINE',
  MARINE_HULL: 'MARINE',
  AVIATION: 'MARINE',
  ENGINEERING_CAR: 'ENGINEERING',
  ENGINEERING_EAR: 'ENGINEERING',
  ENGINEERING_MACHINERY_BREAKDOWN: 'ENGINEERING',
  ENGINEERING_ELECTRONIC_EQUIPMENT: 'ENGINEERING',
  PUBLIC_GENERAL_LIABILITY: 'LIABILITY',
  PROFESSIONAL_INDEMNITY: 'LIABILITY',
  PRODUCT_LIABILITY: 'LIABILITY',
  WORKMEN_COMPENSATION_EMPLOYER_LIABILITY: 'LIABILITY',
  CYBER: 'LIABILITY',
  FIDELITY_GUARANTEE: 'LIABILITY',
  MEDICAL_HEALTH: 'PERSON',
  PERSONAL_ACCIDENT: 'PERSON',
  TRAVEL: 'PERSON',
  LIFE_INDIVIDUAL: 'PERSON',
  LIFE_GROUP: 'PERSON',
  LIFE_CREDIT: 'PERSON',
  LIFE_SAVINGS_INVESTMENT: 'PERSON',
  LIFE_PENSION_ANNUITY: 'PERSON',
};

export interface CoverageTerm {
  code: string;
  nameAr: string;
  nameEn: string;
  /** Empty ⟶ every line. */
  families: readonly CoverageFamily[];
}

const term = (
  code: string,
  nameAr: string,
  nameEn: string,
  ...families: CoverageFamily[]
): CoverageTerm => ({ code, nameAr, nameEn, families });

export const NAMED_PERILS: readonly CoverageTerm[] = [
  term('FIRE', 'حريق', 'Fire', 'PROPERTY', 'ENGINEERING', 'MOTOR', 'MARINE'),
  term('LIGHTNING', 'صاعقة', 'Lightning', 'PROPERTY', 'ENGINEERING'),
  term('EXPLOSION', 'انفجار', 'Explosion', 'PROPERTY', 'ENGINEERING', 'MOTOR'),
  term('EARTHQUAKE', 'زلزال', 'Earthquake', 'PROPERTY', 'ENGINEERING'),
  term(
    'STORM_FLOOD',
    'عواصف وفيضانات وسيول',
    'Storm and flood',
    'PROPERTY',
    'ENGINEERING',
    'MOTOR',
  ),
  term(
    'WATER_DAMAGE',
    'أضرار المياه وانفجار الأنابيب',
    'Water damage and burst pipes',
    'PROPERTY',
  ),
  term(
    'RIOT_STRIKE',
    'شغب واضطرابات وإضرابات',
    'Riot, strike and civil commotion',
    'PROPERTY',
    'ENGINEERING',
    'MOTOR',
    'MARINE',
  ),
  term(
    'MALICIOUS_DAMAGE',
    'أضرار متعمَّدة',
    'Malicious damage',
    'PROPERTY',
    'MOTOR',
  ),
  term(
    'IMPACT',
    'اصطدام مركبات أو سقوط طائرات',
    'Impact by vehicles or aircraft',
    'PROPERTY',
  ),
  term('THEFT', 'سرقة', 'Theft', 'PROPERTY', 'MOTOR', 'MARINE'),
  term(
    'BURGLARY',
    'سطو بالكسر والخلع',
    'Burglary by forcible entry',
    'PROPERTY',
  ),
  term('COLLISION', 'تصادم وانقلاب', 'Collision and overturning', 'MOTOR'),
  term(
    'THIRD_PARTY_BODILY_INJURY',
    'إصابات الغير الجسدية',
    'Third-party bodily injury',
    'MOTOR',
    'LIABILITY',
  ),
  term(
    'THIRD_PARTY_PROPERTY_DAMAGE',
    'أضرار ممتلكات الغير',
    'Third-party property damage',
    'MOTOR',
    'LIABILITY',
    'ENGINEERING',
  ),
  term('SINKING_STRANDING', 'غرق أو جنوح', 'Sinking or stranding', 'MARINE'),
  term('JETTISON', 'الرمي في البحر', 'Jettison', 'MARINE'),
  term(
    'LOADING_UNLOADING',
    'أضرار التحميل والتنزيل',
    'Loading and unloading damage',
    'MARINE',
  ),
  term(
    'MACHINERY_BREAKDOWN',
    'عطل ميكانيكي أو كهربائي',
    'Mechanical or electrical breakdown',
    'ENGINEERING',
  ),
  term(
    'CONTRACT_WORKS_DAMAGE',
    'أضرار أعمال المقاولة',
    'Damage to contract works',
    'ENGINEERING',
  ),
  term(
    'PROFESSIONAL_NEGLIGENCE',
    'خطأ مهني أو إهمال',
    'Professional error or negligence',
    'LIABILITY',
  ),
  term('PRODUCT_DEFECT', 'عيب في المنتج', 'Product defect', 'LIABILITY'),
  term('WORK_INJURY', 'إصابة عمل', 'Work injury', 'LIABILITY', 'PERSON'),
  term(
    'EMPLOYEE_DISHONESTY',
    'خيانة أمانة الموظفين',
    'Employee dishonesty',
    'LIABILITY',
  ),
  term(
    'CYBER_BREACH',
    'اختراق أنظمة أو بيانات',
    'System or data breach',
    'LIABILITY',
  ),
  term('ACCIDENTAL_DEATH', 'وفاة بحادث', 'Accidental death', 'PERSON'),
  term(
    'DISABILITY',
    'عجز كلي أو جزئي',
    'Total or partial disability',
    'PERSON',
  ),
  term('DEATH_ANY_CAUSE', 'وفاة لأي سبب', 'Death from any cause', 'PERSON'),
  term('INPATIENT', 'علاج داخل المستشفى', 'In-patient treatment', 'PERSON'),
  term('OUTPATIENT', 'علاج خارج المستشفى', 'Out-patient treatment', 'PERSON'),
  term('MATERNITY', 'حمل وولادة', 'Maternity', 'PERSON'),
  term(
    'TRAVEL_MEDICAL_EMERGENCY',
    'طوارئ طبية في السفر',
    'Medical emergency while travelling',
    'PERSON',
  ),
];

export const COVERAGE_EXTENSIONS: readonly CoverageTerm[] = [
  term(
    'DEBRIS_REMOVAL',
    'إزالة الأنقاض',
    'Removal of debris',
    'PROPERTY',
    'ENGINEERING',
  ),
  term(
    'PROFESSIONAL_FEES',
    'أتعاب المهندسين والاستشاريين',
    'Architects’ and consultants’ fees',
    'PROPERTY',
    'ENGINEERING',
  ),
  term('LOSS_OF_RENT', 'فقدان الإيجار', 'Loss of rent', 'PROPERTY'),
  term(
    'ALTERNATIVE_ACCOMMODATION',
    'سكن بديل',
    'Alternative accommodation',
    'PROPERTY',
  ),
  term(
    'TEMPORARY_REMOVAL',
    'نقل مؤقت للممتلكات',
    'Temporary removal of property',
    'PROPERTY',
  ),
  term(
    'REINSTATEMENT_VALUE',
    'التعويض بقيمة الاستبدال',
    'Reinstatement value',
    'PROPERTY',
    'ENGINEERING',
  ),
  term(
    'AUTOMATIC_REINSTATEMENT',
    'إعادة مبلغ التأمين تلقائياً بعد المطالبة',
    'Automatic reinstatement of the sum insured',
    'PROPERTY',
    'ENGINEERING',
  ),
  term('CAPITAL_ADDITIONS', 'إضافات رأسمالية', 'Capital additions', 'PROPERTY'),
  term('NATURAL_PERILS_MOTOR', 'أخطار طبيعية', 'Natural perils', 'MOTOR'),
  term(
    'ROADSIDE_ASSISTANCE',
    'مساعدة على الطريق',
    'Roadside assistance',
    'MOTOR',
  ),
  term('REPLACEMENT_VEHICLE', 'سيارة بديلة', 'Replacement vehicle', 'MOTOR'),
  term('AGENCY_REPAIR', 'إصلاح داخل الوكالة', 'Agency repair', 'MOTOR'),
  term(
    'PASSENGER_PERSONAL_ACCIDENT',
    'حوادث شخصية للسائق والركاب',
    'Personal accident for driver and passengers',
    'MOTOR',
  ),
  term(
    'GEOGRAPHIC_EXTENSION',
    'توسعة جغرافية خارج المملكة',
    'Geographical extension outside the Kingdom',
    'MOTOR',
    'PERSON',
    'LIABILITY',
  ),
  term('WAR_RISKS', 'أخطار الحرب', 'War risks', 'MARINE'),
  term('STRIKES_CLAUSES', 'شروط الإضرابات', 'Strikes clauses', 'MARINE'),
  term(
    'WAREHOUSE_TO_WAREHOUSE',
    'من المخزن إلى المخزن',
    'Warehouse to warehouse',
    'MARINE',
  ),
  term(
    'MAINTENANCE_PERIOD',
    'فترة الصيانة',
    'Maintenance period',
    'ENGINEERING',
  ),
  term(
    'CROSS_LIABILITY',
    'المسؤولية المتبادلة',
    'Cross liability',
    'ENGINEERING',
    'LIABILITY',
  ),
  term(
    'EXPRESS_FREIGHT',
    'أجور الشحن السريع والعمل الإضافي',
    'Express freight and overtime',
    'ENGINEERING',
  ),
  term(
    'DEFENCE_COSTS',
    'مصاريف الدفاع القانوني',
    'Legal defence costs',
    'LIABILITY',
  ),
  term(
    'RETROACTIVE_COVER',
    'تغطية بأثر رجعي',
    'Retroactive cover',
    'LIABILITY',
  ),
  term(
    'EXTENDED_REPORTING',
    'فترة إبلاغ ممتدّة',
    'Extended reporting period',
    'LIABILITY',
  ),
  term('DENTAL', 'أسنان', 'Dental', 'PERSON'),
  term('OPTICAL', 'نظارات وبصريات', 'Optical', 'PERSON'),
  term('CHRONIC_CONDITIONS', 'أمراض مزمنة', 'Chronic conditions', 'PERSON'),
  term(
    'REPATRIATION',
    'نقل الجثمان والإعادة إلى الوطن',
    'Repatriation',
    'PERSON',
  ),
];

/** What a sum insured is a sum OF. Offered on every line. */
export const SUM_INSURED_KINDS: readonly CoverageTerm[] = [
  term('BUILDINGS', 'المباني', 'Buildings'),
  term('CONTENTS', 'المحتويات', 'Contents'),
  term('STOCK', 'البضائع والمخزون', 'Stock'),
  term('MACHINERY', 'الآلات والمعدات', 'Machinery and equipment'),
  term('VEHICLE', 'قيمة المركبة', 'Vehicle value'),
  term('CARGO', 'قيمة الشحنة', 'Cargo value'),
  term('CONTRACT_VALUE', 'قيمة المقاولة', 'Contract value'),
  term('GROSS_PROFIT', 'إجمالي الربح', 'Gross profit'),
  term('MONEY_IN_TRANSIT', 'النقد أثناء النقل', 'Money in transit'),
  term(
    'LIMIT_PER_OCCURRENCE',
    'حد المسؤولية للحادث الواحد',
    'Limit per occurrence',
  ),
  term('ANNUAL_AGGREGATE', 'الحد السنوي الإجمالي', 'Annual aggregate limit'),
  term('PER_PERSON', 'المبلغ للشخص الواحد', 'Amount per person'),
  term('OTHER', 'أخرى', 'Other'),
];

export function coverageFamilyOf(
  lineCode: string | null,
): CoverageFamily | null {
  return lineCode === null ? null : (FAMILY_OF_LINE[lineCode] ?? null);
}

function offered(
  list: readonly CoverageTerm[],
  family: CoverageFamily | null,
): CoverageTerm[] {
  return list.filter(
    (t) =>
      family === null || t.families.length === 0 || t.families.includes(family),
  );
}

export interface CoverageTermLists {
  family: CoverageFamily | null;
  sumInsuredKinds: CoverageTerm[];
  namedPerils: CoverageTerm[];
  extensions: CoverageTerm[];
}

/** The three lists a quotation on this line picks from. */
export function coverageTermsForLine(
  lineCode: string | null,
): CoverageTermLists {
  const family = coverageFamilyOf(lineCode);
  return {
    family,
    sumInsuredKinds: [...SUM_INSURED_KINDS],
    namedPerils: offered(NAMED_PERILS, family),
    extensions: offered(COVERAGE_EXTENSIONS, family),
  };
}

/** The codes of `picked` that this line's list does not offer. Empty ⟶ all are offered. */
export function codesNotOffered(
  picked: readonly string[],
  list: readonly CoverageTerm[],
): string[] {
  const known = new Set(list.map((t) => t.code));
  return picked.filter((code) => !known.has(code));
}
