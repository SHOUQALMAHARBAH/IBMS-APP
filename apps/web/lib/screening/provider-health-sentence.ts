/**
 * 🔴 OWNER DECISION 214, ANSWER 18 — THE PROVIDER'S STATE, SAID IN HER SENTENCES.
 *
 * ## What happened
 *
 * `/screening-health` printed `ProviderHealth.detail`, which four providers compose in ENGLISH
 * across ten sites. The live act read it as a reader does and found «Sanctions cache refreshed 0h
 * ago. Covers SANCTIONS only (OFAC SDN + UN Consolidated)» on an Arabic screen.
 *
 * ⛔ That is the api sending PROSE AS DATA — the `UNASSIGNED_GEOGRAPHY_LABEL` defect, whose repair
 * this repository already recorded: absence travels, and the web words it.
 *
 * ## Her ruling, and what it decides
 *
 * «The server sends facts and the screen writes the sentence.» So the api sends `healthFacts` — a
 * kind, an age in whole hours, the office's ceiling, and whether the coverage is sanctions-only —
 * and this function writes one of her six.
 *
 * ⚠️ THE SANCTIONS CLAUSE IS APPENDED, NOT SUBSTITUTED. She lists it as an addition («add
 * «تشمل قوائم العقوبات فقط.»»), so it follows whichever of the five applies rather than replacing
 * it — a provider can be both stale AND sanctions-only, which the built-in cache is.
 *
 * ⛔ AND A PROVIDER THAT SENDS NO FACTS AT ALL GETS NO SENTENCE. An older api, or one this web
 * build does not know, must not be described by a guess; `null` lets the caller render nothing,
 * which is honest, rather than «the provider could not be reached», which would be a claim.
 */
import type { TranslationKey } from '../i18n/translations';

export interface ProviderHealthFacts {
  kind: 'FRESH' | 'STALE' | 'NEVER_REFRESHED' | 'NOT_CONFIGURED' | 'UNREACHABLE';
  ageHours?: number;
  staleAfterHours?: number;
  sanctionsOnly?: boolean;
}

export function providerHealthSentence(
  facts: ProviderHealthFacts | undefined,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
): string | null {
  if (facts === undefined) return null;

  const base = ((): string | null => {
    switch (facts.kind) {
      case 'NOT_CONFIGURED':
        return t('shHealthNotConfigured');
      case 'UNREACHABLE':
        return t('shHealthUnreachable');
      case 'NEVER_REFRESHED':
        return t('shHealthNeverRefreshed');
      case 'STALE':
        /*
         * ⚠️ BOTH FIGURES OR NEITHER. Her stale sentence names the age AND the limit, so a
         * provider that reports one without the other cannot be described by it — and «الحد
         * undefined ساعة» is worse than the shorter true sentence.
         */
        return facts.ageHours === undefined || facts.staleAfterHours === undefined
          ? t('shHealthReachableNoDate')
          : t('shHealthStale', {
              n: facts.ageHours,
              m: facts.staleAfterHours,
            });
      case 'FRESH':
        /*
         * ⚠️ AND THE CASE HER FIVE DO NOT COVER, which her own instruction provides for: a
         * reachable on-premise engine answers with a dataset NAME and nothing about when it was
         * built. ⛔ `0` is not substituted — it would read as «refreshed this hour».
         */
        return facts.ageHours === undefined
          ? t('shHealthReachableNoDate')
          : t('shHealthFresh', { n: facts.ageHours });
      default:
        return null;
    }
  })();

  if (base === null) return null;
  return facts.sanctionsOnly === true
    ? `${base} ${t('shHealthSanctionsOnly')}`
    : base;
}
