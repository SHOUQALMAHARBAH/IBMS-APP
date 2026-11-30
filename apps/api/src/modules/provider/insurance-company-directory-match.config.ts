/**
 * 🔴 OWNER DECISION 167/3 — BEFORE REGISTERING AN INSURANCE COMPANY, MATCH IT AGAINST THE
 * DIRECTORY ON EVERY IDENTIFIER, AND THE NAME ALONE IS NOT ENOUGH.
 *
 * Her words: «وقبل التسجيل يطابق النظام مع الدليل على كل القيم (الاسم بإملاء مختلف ة/ه
 * وأ/ا · الرقم الوطني للمنشأة · الترخيص · السجل التجاري · الهاتف · البريد)؛ الاسم وحده لا
 * يكفي. إن طلعت نفسها تُربَط بالموجودة بدل نسخة ثانية» — confirmed 28 Nov, «اه».
 *
 * ## What this file is, and what it deliberately is not
 *
 * It is PURE. No Prisma client, no repository, no exception: it takes the registration's
 * values and ONE candidate already read from the database, and reports which identifiers
 * agree. The refusal, the linking and the sentence are the caller's
 * (`insurance-company-registration.service.ts`), for the reason
 * `computeDataShareReadiness` states one module over: a rule worth testing is worth
 * testing without a database.
 *
 * ## ⛔ IT DOES NOT REUSE `canonicalNameTokens`, AND THAT IS NOT AN OVERSIGHT
 *
 * `compliance-risk/watchlist-match.config.ts` already canonicalises names — but it is a
 * PERSON-name transliteration engine for sanctions screening, built on a curated table of
 * Latin/Arabic variant groups («abdul rahman» ↔ «عبد الرحمن»), and its own header records
 * the three defects that table caused when it was applied one level too wide. Measured: its
 * `normalizeSingleToken` lowercases, strips punctuation and collapses whitespace, and folds
 * NEITHER ة/ه NOR أ/ا/إ — so it does not answer this ruling's question at all.
 *
 * A company name is a different thing matched for a different reason, and the rule belongs
 * to its own layer. Reaching into the screening table would also mean that adding a person's
 * name variant there could change whether two insurance companies are the same company.
 *
 * ## The orthographic classes folded, and the one deliberately not
 *
 * She named two classes, and both are folded:
 *
 *   ة → ه     taa marbuta against haa — «الأهلية» / «الأهليه»
 *   أ إ آ ٱ → ا   the alef family — «الأهلية» / «الاهلية»
 *
 * ⚠️ `آ` AND `ٱ` ARE A STATED JUDGEMENT. Her list writes «أ/ا/إ», three forms; `آ` (alef
 * madda) and `ٱ` (alef wasla) are members of the same class and excluding them would mean
 * «آمنة» and «امنة» fail to match on exactly the variation she is ruling about. Reversible
 * in one line if she meant the three literally.
 *
 * Tashkeel (َ ُ ِ ّ ْ ً ٌ ٍ) and tatweel (ـ) are REMOVED rather than folded. They are not a
 * spelling variant — they are marks that may or may not be typed over identical letters —
 * so removing them is normalisation, not a widening of her list.
 *
 * ⛔ AND `ى` → `ي` IS NOT FOLDED, THOUGH IT IS THE COMMONEST THIRD CLASS IN REAL ARABIC
 * DATA ENTRY. She named two classes and extending a ruling's scope is a decision, not a
 * build (message 51's lesson about decision 155 ruling 4). It is REPORTED as an open cell
 * rather than quietly added, and `insurance-company-directory-match.config.spec.ts` pins it
 * in the NOT-FOLDED direction so the omission is visible rather than forgotten.
 */

/**
 * The identifiers matched, in the order her ruling lists them.
 *
 * `name` is a member and is also the one that cannot decide anything on its own — see
 * {@link DirectoryMatchVerdict.isMatch}. Keeping it IN the list rather than outside is what
 * lets a reader see that it was compared and found to agree, which is the fact a human needs
 * when the verdict is "not a match" and the two rows nonetheless look alike.
 */
export const DIRECTORY_IDENTIFIERS = [
  'name',
  'nationalEstablishmentNo',
  'commercialRegistrationNo',
  'licenseNumber',
  'phone',
  'email',
] as const;

export type DirectoryIdentifier = (typeof DIRECTORY_IDENTIFIERS)[number];

/**
 * The identifiers that can decide a match by themselves — every one but the name.
 *
 * DERIVED from the list above rather than written out again, so a seventh identifier is
 * strong by default and whoever adds a second weak one has to say so here.
 */
export const DECIDING_IDENTIFIERS: readonly DirectoryIdentifier[] =
  DIRECTORY_IDENTIFIERS.filter((id) => id !== 'name');

/** What a registration supplies, and what a directory candidate holds. Same shape both sides. */
export interface DirectoryIdentity {
  name?: string | null;
  /** The Arabic legal name, when the record carries one. Matched against both name fields. */
  nameAr?: string | null;
  nationalEstablishmentNo?: string | null;
  commercialRegistrationNo?: string | null;
  /** Every licence number on record for the company — a company may hold more than one term. */
  licenseNumbers?: readonly string[];
  phone?: string | null;
  email?: string | null;
}

export interface DirectoryMatchVerdict {
  /** Which of her six identifiers agreed, in her own order. */
  agreeing: DirectoryIdentifier[];
  /** Did the name agree, by either half, after folding? Reported even when it cannot decide. */
  nameAgrees: boolean;
  /**
   * TRUE only when an identifier OTHER than the name agrees.
   *
   * This is «الاسم وحده لا يكفي» made structural. It is not a comment and not a threshold a
   * caller can tune: a verdict carrying `['name']` and nothing else is `isMatch: false`, so
   * the one sentence her ruling guards against — a second copy created because two different
   * companies share a name — cannot be produced by a caller that forgot a rule.
   */
  isMatch: boolean;
}

/**
 * Tashkeel, tatweel and the zero-width marks that survive a copy-paste out of a PDF.
 *
 * WRITTEN AS ESCAPES, NOT LITERALS, AND `no-irregular-whitespace` WAS RIGHT TO REFUSE THE
 * FIRST VERSION. It pasted the characters themselves, which put U+200B..U+200F -- zero-width
 * space, the two joiners and the two directional marks -- INVISIBLY into this line. A reader
 * could not see what the class held, and an editor trimming "trailing whitespace" could change
 * what the matcher folds without anyone noticing a diff.
 *
 *   0610-061A  Arabic signs above the line
 *   064B-065F  tashkeel, fathatan through the low marks
 *   0670       superscript alef
 *   06D6-06ED  Quranic annotation marks
 *   0640       tatweel, the kashida stretch
 *   200B-200F  zero-width space, ZWNJ, ZWJ, LRM, RLM
 */
const ARABIC_MARKS =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F]/g;

/**
 * Fold one string to the form two spellings of the same name share.
 *
 * Exported because the spec asserts each class on its own, and because a caller rendering
 * "we matched these as the same name" should be able to show what it compared.
 */
export function foldArabicOrthography(value: string): string {
  return value
    .normalize('NFKC')
    .replace(ARABIC_MARKS, '')
    .replace(/[أإآٱ]/g, 'ا') // أ إ آ ٱ -> ا
    .replace(/ة/g, 'ه'); // ة -> ه
}

/**
 * A company name reduced to what a match is made on: folded, lower-cased, punctuation
 * dropped, whitespace collapsed.
 *
 * ⛔ WORD ORDER IS KEPT, unlike the screening canonicaliser's sorted token set. Two
 * companies are not the same company because their names are anagrams, and an insurance
 * market really does contain «الشرق للتأمين» and «التأمين الشرق» as distinct registrations.
 */
export function canonicalCompanyName(value: string): string {
  return foldArabicOrthography(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

/**
 * Compare a reference by its digits alone.
 *
 * An establishment number, a commercial register entry and a licence number are written with
 * every kind of separator a form permits — `12345/2019`, `12345-2019`, `12345 2019` — and a
 * match that depended on the punctuation would miss the same company typed by two people.
 * Arabic-Indic digits are mapped to ASCII, because a register copied from an Arabic document
 * carries ٠١٢٣ and the same number typed on a Latin keyboard does not.
 */
export function canonicalReference(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\D+/g, '');
}

/** Jordan. Named rather than inline: this is the one place the matcher knows a country. */
const JORDAN_COUNTRY_CODE = '962';

/**
 * A phone number reduced to its national significant number.
 *
 * `+962 6 500 1234` and `06 500 1234` are the same subscriber, and both forms are typed into
 * real records. The country code and the trunk zero are the two things that differ:
 * the international form carries the first and not the second, the national form the reverse.
 *
 * ⚠️ MY FIRST VERSION COMPARED THE LAST NINE DIGITS AND ITS OWN SPEC CAUGHT IT. Jordan's NSN
 * is eight digits for a landline and nine for a mobile, so a fixed window cannot align the
 * two forms: `+962 6 500 1234` ends `265001234` while `06 500 1234` ends `065001234` — the
 * trunk zero sits inside the window on one side and outside it on the other. The prefixes
 * have to be removed by what they ARE, not by counting from the end.
 */
export function canonicalPhone(value: string): string {
  let digits = canonicalReference(value);
  if (digits.startsWith('00' + JORDAN_COUNTRY_CODE)) {
    digits = digits.slice(2 + JORDAN_COUNTRY_CODE.length);
  } else if (
    digits.startsWith(JORDAN_COUNTRY_CODE) &&
    // Only when what follows could be an NSN — so a local number that happens to begin 962
    // is left whole rather than being read as its own country code.
    digits.length > 9
  ) {
    digits = digits.slice(JORDAN_COUNTRY_CODE.length);
  }
  return digits.startsWith('0') ? digits.slice(1) : digits;
}

/** An email by its case-folded whole value. ⛔ The local part is NOT lower-cased away from
 * the domain only — an address is compared as one string, because the two halves together
 * are the identifier. */
export function canonicalEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** Both halves of a name, folded, with blanks dropped. */
function nameForms(identity: DirectoryIdentity): string[] {
  return [identity.name, identity.nameAr]
    .map((n) => (n ? canonicalCompanyName(n) : ''))
    .filter((n) => n.length > 0);
}

/**
 * Do these two identities agree on any name field?
 *
 * Cross-compared: a registration's Latin name may legitimately equal a candidate's Arabic
 * field and the other way round, because an office typing an Arabic name into the field
 * labelled `legalName` is the ordinary case rather than an error.
 */
function namesAgree(a: DirectoryIdentity, b: DirectoryIdentity): boolean {
  const left = nameForms(a);
  const right = nameForms(b);
  return left.some((l) => right.includes(l));
}

/**
 * Compare a registration against ONE directory candidate.
 *
 * ⛔ A BLANK NEVER AGREES WITH A BLANK. Two companies that both left the commercial register
 * field empty have not told us anything about each other, and an empty-equals-empty rule
 * would make the first two companies registered with sparse records into the same company.
 * Every comparison below requires BOTH sides non-empty after canonicalisation — which is the
 * same reason `canonicalNameTokens` returns `[]` for an unusable name and tells its callers
 * never to read that as "matches everything".
 */
export function matchDirectoryCandidate(
  registration: DirectoryIdentity,
  candidate: DirectoryIdentity,
): DirectoryMatchVerdict {
  const agreeing: DirectoryIdentifier[] = [];

  const bothAgree = (
    left: string | null | undefined,
    right: string | null | undefined,
    canonical: (v: string) => string,
  ): boolean => {
    if (!left || !right) return false;
    const l = canonical(left);
    const r = canonical(right);
    return l.length > 0 && l === r;
  };

  const nameAgrees = namesAgree(registration, candidate);
  if (nameAgrees) agreeing.push('name');

  if (
    bothAgree(
      registration.nationalEstablishmentNo,
      candidate.nationalEstablishmentNo,
      canonicalReference,
    )
  ) {
    agreeing.push('nationalEstablishmentNo');
  }

  if (
    bothAgree(
      registration.commercialRegistrationNo,
      candidate.commercialRegistrationNo,
      canonicalReference,
    )
  ) {
    agreeing.push('commercialRegistrationNo');
  }

  // A company may hold several licence terms; any shared number is the same company.
  const ourLicences = (registration.licenseNumbers ?? [])
    .map(canonicalReference)
    .filter((v) => v.length > 0);
  const theirLicences = new Set(
    (candidate.licenseNumbers ?? [])
      .map(canonicalReference)
      .filter((v) => v.length > 0),
  );
  if (ourLicences.some((v) => theirLicences.has(v))) {
    agreeing.push('licenseNumber');
  }

  if (bothAgree(registration.phone, candidate.phone, canonicalPhone)) {
    agreeing.push('phone');
  }

  if (bothAgree(registration.email, candidate.email, canonicalEmail)) {
    agreeing.push('email');
  }

  return {
    agreeing,
    nameAgrees,
    isMatch: agreeing.some((id) => id !== 'name'),
  };
}

/**
 * The strongest candidate among many, or `null` when none is a match.
 *
 * "Strongest" is the count of agreeing identifiers, and ties keep the FIRST candidate the
 * caller passed — so the ordering decision stays with the query that read them rather than
 * being invented here out of whatever order the planner returned, which is the
 * under-specified-selection shape this repository has taken CI red on before.
 */
export function bestDirectoryMatch<T extends DirectoryIdentity>(
  registration: DirectoryIdentity,
  candidates: readonly T[],
): { candidate: T; verdict: DirectoryMatchVerdict } | null {
  let best: { candidate: T; verdict: DirectoryMatchVerdict } | null = null;
  for (const candidate of candidates) {
    const verdict = matchDirectoryCandidate(registration, candidate);
    if (!verdict.isMatch) continue;
    if (
      best === null ||
      verdict.agreeing.length > best.verdict.agreeing.length
    ) {
      best = { candidate, verdict };
    }
  }
  return best;
}
