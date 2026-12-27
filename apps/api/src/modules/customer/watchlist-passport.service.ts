import { Injectable } from '@nestjs/common';
import type { WatchlistEntry } from '@ibms/db';
import { WatchlistEntryRepository } from '../../repositories/watchlist-entry.repository';
import {
  IdentityDocumentKeyService,
  normalizeDocumentNumber,
} from '../security/identity-document-key.service';

/**
 * MODULE 3 item 2 — SCREENING READS THE PASSPORT.
 *
 * The synced lists carry passport numbers inside free text (OFAC's remarks, the UN's comments), so a
 * person listed under another spelling is still identifiable by their document. This turns those
 * numbers into the same keyed fingerprints the customer rows hold and compares the two.
 *
 * ⛔ No customer's passport is DECRYPTED to screen them. The recurring batch screens every active
 * customer every four hours, and opening every stored passport each time would be a routine bulk
 * read of Highly Confidential data, under the system account, at night.
 */
@Injectable()
export class WatchlistPassportService {
  /** One published generation's index. The key names the generation, so a sync replaces it. */
  private cache: { version: string; byKey: Map<string, string[]> } | null =
    null;

  constructor(
    private readonly entries: WatchlistEntryRepository,
    private readonly documentKeys: IdentityDocumentKeyService,
  ) {}

  async findByDocumentKey(documentKey: string): Promise<WatchlistEntry[]> {
    const byKey = await this.index();
    const ids = byKey.get(documentKey) ?? [];
    return ids.length === 0 ? [] : this.entries.findPublishedByIds(ids);
  }

  private async index(): Promise<Map<string, string[]>> {
    const version = await this.entries.publishedGenerationKey();
    if (this.cache?.version === version) return this.cache.byKey;
    const byKey = new Map<string, string[]>();
    for (const row of await this.entries.findPublishedNamingAPassport()) {
      for (const passport of passportNumbersIn(row.remarks)) {
        // Every key this process holds: a customer row written before a key rotation still matches.
        for (const key of this.documentKeys.forLookup(passport)) {
          byKey.set(key, [...(byKey.get(key) ?? []), row.id]);
        }
      }
    }
    this.cache = { version, byKey };
    return byKey;
  }
}

/**
 * The passport numbers a list entry's free text names: «Passport A123456 (Iraq)», «Passport number
 * B-998877», «passport no. 12345678».
 *
 * A number must hold a digit, which is what tells «Passport A123456» from «passport expired».
 */
export function passportNumbersIn(remarks: string | null): string[] {
  if (!remarks) return [];
  const found = new Set<string>();
  for (const m of remarks.matchAll(
    /passport(?: (?:number|no)\b\.?)?:? {0,2}([A-Za-z0-9][A-Za-z0-9-]{4,19})/gi,
  )) {
    const number = normalizeDocumentNumber(m[1]);
    if (/[0-9]/.test(number)) found.add(number);
  }
  return [...found];
}
