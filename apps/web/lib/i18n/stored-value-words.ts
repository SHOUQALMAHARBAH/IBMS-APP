import { ENUM_LABEL } from './enum-labels';
import { lookupOptional, type Language } from './translations';

/**
 * A STORED CLASSIFICATION'S OWN WORD, falling back to the stored value rather than to nothing.
 *
 * ## 🔴 WHY THIS FILE EXISTS — FIVE SCREENS WERE RENDERING A TOKEN WHOSE ARABIC WAS ALREADY WRITTEN
 *
 * `check:rendered-stored-values` matched a CLOSED SET of whole field names, so `{r.riskType}`,
 * `{r.legalBasis}`, `{r.listSource}` and `{e.changeType}` all slipped past it: `type` was in the
 * list and `riskType` is not the word `type`. Measured, every one of those four enums already had
 * a label map in `ENUM_LABEL` — so five sites printed `professional_indemnity`,
 * `ADEQUACY_DECISION`, `OFAC_SDN` and `COVERAGE_INCREASE` at an Arabic reader while the words sat
 * in the dictionary. That is the `/vendors` class, found three times by reading and three more
 * times only once the matcher could see it.
 *
 * ## ⚠️ `lookupOptional` AND A FALLBACK TO THE STORED VALUE, NOT `t()` DIRECTLY
 *
 * `translate()` returns nothing for a key the dictionary lacks, so a NEW member would render an
 * EMPTY cell — which is worse than a raw token, because an empty cell reads as «this record has no
 * value» rather than as a missing word. The stored value is the fallback, and
 * `check:hardcoded-english` is what catches the missing word itself.
 *
 * ⛔ AND THIS IS ONE HOME FOR ALL OF THEM, deliberately. `vendor-words.ts` exists because
 * `/vendors` and `/vendors/[id]` carried the identical pair of raw renders and fixing them per
 * screen would have been two copies of one rule — and `{r.legalBasis}` is already on TWO screens
 * (`/cross-border-transfers` and `/dpo-workspace`) for the same reason.
 */

/** The risk-register entry's type — `/operational-pi-risk`. */
export function riskRegisterTypeWord(
  value: string,
  language: Language,
): string {
  return (
    lookupOptional(
      language,
      ENUM_LABEL.RiskRegisterType[
        value as keyof typeof ENUM_LABEL.RiskRegisterType
      ],
    ) ?? value
  );
}

/**
 * A cross-border transfer's legal basis — `/cross-border-transfers` AND `/dpo-workspace`.
 *
 * ⚠️ TWO SCREENS, ONE RULE. Both rendered it raw, which is why this is a function rather than two
 * inline lookups: the day a basis is added, one screen would have been updated and the other left.
 */
export function legalBasisWord(value: string, language: Language): string {
  return (
    lookupOptional(
      language,
      ENUM_LABEL.CrossBorderLegalBasis[
        value as keyof typeof ENUM_LABEL.CrossBorderLegalBasis
      ],
    ) ?? value
  );
}

/** Which sanctions list an entry came from — `/screening-matches`. */
export function watchlistSourceWord(value: string, language: Language): string {
  // `OFAC_SDN (SDGT)` — a source may carry the publisher's programme after it: the name is worded
  // and the programme is kept as the publisher writes it.
  const [, code, programme] = /^([A-Z_]+)( \(.*\))?$/.exec(value) ?? [];
  const name = lookupOptional(
    language,
    ENUM_LABEL.WatchlistSource[code as keyof typeof ENUM_LABEL.WatchlistSource],
  );
  return name === undefined || name === null ? value : `${name}${programme ?? ''}`;
}

/**
 * A screening provider's name, in the reader's own language — walk finding Q5, pattern ن٦.
 *
 * ⚠️ THE FALLBACK IS THE PROVIDER'S OWN NAME, AND IT IS NOT A STOPGAP. A COMMERCIAL provider is
 * a vendor whose name belongs on screen exactly as the vendor writes it — the same rule an
 * insurer's legal name follows. What this replaces is the BUILT-IN provider's name, which is
 * ours: «Built-in watchlist cache (OFAC SDN + UN Consolidated)» on an Arabic screen.
 */
export function screeningProviderWord(
  kind: string,
  fallbackName: string,
  language: Language,
): string {
  return (
    lookupOptional(
      language,
      ENUM_LABEL.ScreeningProviderKind[
        kind as keyof typeof ENUM_LABEL.ScreeningProviderKind
      ],
    ) ?? fallbackName
  );
}

/** What an endorsement changed — `EndorsementSection`, on three record screens. */
export function endorsementChangeTypeWord(
  value: string,
  language: Language,
): string {
  return (
    lookupOptional(
      language,
      ENUM_LABEL.EndorsementChangeType[
        value as keyof typeof ENUM_LABEL.EndorsementChangeType
      ],
    ) ?? value
  );
}
