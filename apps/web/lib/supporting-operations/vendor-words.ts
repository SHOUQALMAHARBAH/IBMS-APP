import { ENUM_LABEL } from '../i18n/enum-labels';
import { lookupOptional } from '../i18n/translations';
import type { Language } from '../i18n/translations';

/*
 * A VENDOR'S TYPE AND RISK TIER, AS WORDS — owner decision 195 ruling 6.
 *
 * ## WHY THIS IS A MODULE AND NOT TWO HELPERS PER SCREEN
 *
 * Both renders were RAW on both screens, and her walk names the list one:
 * *«شاشة الموردون مصيبة كبرى … ما بتسجل غير الاسم و نوع المورد»*. Measured:
 *
 *   `/vendors`      `{vendor.vendorType}` and `{vendor.riskTier ?? 'unassigned'}`
 *   `/vendors/[id]` `{vendor.vendorType}` and `{vendor.riskTier ?? t('vendUnassigned')}`
 *
 * — so the type was the stored enum at an Arabic reader in BOTH places, the tier was raw in both,
 * and the list's fallback was **hardcoded English** (which `check:hardcoded-english` already
 * reported as class 17, «lowercase-rendered»). ⟶ Fixing them per screen would have been two
 * copies of one rule, free to disagree the day a vendor type is added.
 *
 * ⛔ NO NEW ARABIC. `ENUM_LABEL.VendorType`, `ENUM_LABEL.RiskTier` and `vendUnassigned` all ship
 * already — the detail screen was using the third for this exact cell while rendering the tier
 * beside it raw.
 *
 * ## ⚠️ `lookupOptional` AND A FALLBACK TO THE STORED VALUE, NOT `t()` DIRECTLY
 *
 * `translate()` returns nothing for a key the dictionary lacks, so a NEW vendor type would render
 * an EMPTY cell — which is worse than a raw token, because an empty cell reads as "this vendor has
 * no type" rather than as a missing word. The stored value is the fallback, and
 * `check:hardcoded-english` is what catches the missing word itself.
 */

/** The vendor type's own word, falling back to the stored value rather than to nothing. */
export function vendorTypeWord(value: string, language: Language): string {
  return (
    lookupOptional(
      language,
      ENUM_LABEL.VendorType[value as keyof typeof ENUM_LABEL.VendorType],
    ) ?? value
  );
}

/**
 * The risk tier's own word, or «غير محدّدة» where the office has not assessed this vendor yet.
 *
 * ⚠️ `null` IS A REAL STATE AND NOT A MISSING VALUE. A vendor is registered before it is assessed,
 * and `/vendors/[id]`'s own guidance says so — *«لم يُحدَّد تصنيف خطر هذا المورّد بعد. حدِّده
 * أولاً، فالجاهزية تُقاس عليه»*. So the absence gets a word rather than a dash.
 */
export function vendorRiskTierWord(
  value: string | null,
  language: Language,
  unassigned: string,
): string {
  if (value === null) return unassigned;
  return (
    lookupOptional(language, ENUM_LABEL.RiskTier[value as keyof typeof ENUM_LABEL.RiskTier]) ??
    value
  );
}
