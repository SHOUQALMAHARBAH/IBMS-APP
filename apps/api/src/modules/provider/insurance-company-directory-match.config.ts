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
 * 🔴 THE IDENTIFIERS THAT CAN DECIDE A MATCH BY THEMSELVES — AND IT IS NOT "EVERY ONE BUT THE
 * NAME". CI STEP 27 IS WHAT TAUGHT ME THAT, AND IT WAS RIGHT.
 *
 * The first version read `DIRECTORY_IDENTIFIERS.filter((id) => id !== 'name')` — any non-name
 * identifier conclusive on its own. That produced **19 failures across two api e2e specs**, every
 * one of them this shape:
 *
 *     agreeingIdentifiers: ["phone", "email"]   expected 409 to be 201
 *
 * Two GENUINELY DIFFERENT companies — different legal names, different establishment numbers,
 * different commercial registers, different licence numbers — sharing a switchboard number and a
 * contact mailbox, which registration fixtures do and which real corporate groups do too. The
 * matcher called them one company and refused the second registration.
 *
 * ⟶ A PHONE NUMBER AND A MAILBOX ARE NOT IDENTITY. They are contact details: one company changes
 * them, and two companies can share them. The three legal references are different in kind —
 * each is unique in a REGISTRY by definition, which is what makes it able to answer "is this the
 * same legal person?" on its own:
 *
 *   CONCLUSIVE      nationalEstablishmentNo   one establishment, one number (already a UNIQUE)
 *                   commercialRegistrationNo  registry-unique
 *                   licenseNumber             regulator-issued
 *   CORROBORATING   phone, email              evidence, never proof
 *
 * ⛔ AND «الاسم وحده لا يكفي» IS STILL HONOURED, because the name alone still decides nothing:
 * what the corroborating pair can do is turn an agreeing NAME into a match, which is the case her
 * ruling is actually about — the same company typed twice, whose contact details naturally agree.
 *
 * ⚠️ HER RULING DOES NOT TIER THEM, so this is a STATED JUDGEMENT. She lists six identifiers and
 * says the name alone is not enough; she does not say a shared phone number proves a company. The
 * alternative — keeping all five conclusive — refuses a real second company for sharing a
 * switchboard, which is a worse failure than missing a duplicate, because a refused registration
 * has no way forward while a missed duplicate is caught by the three legal references anyway.
 */
export const CONCLUSIVE_IDENTIFIERS: readonly DirectoryIdentifier[] = [
  'nationalEstablishmentNo',
  'commercialRegistrationNo',
  'licenseNumber',
];

/** Evidence, never proof. Only ever decisive BESIDE an agreeing name. */
export const CORROBORATING_IDENTIFIERS: readonly DirectoryIdentifier[] = [
  'phone',
  'email',
];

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
   * Which of the three LEGAL references agreed — the subset of `agreeing` that can decide alone.
   *
   * Reported rather than derived by the caller, because the refusal names it: an operator told
   * «the licence number agrees» checks one record, where «this is a duplicate» leaves them
   * guessing which of six values to look at.
   */
  conclusive: DirectoryIdentifier[];
  /**
   * Which CONCLUSIVE references are present on BOTH sides and DISAGREE.
   *
   * Non-empty is positive evidence of two different legal persons, and it VETOES a match that
   * rests only on the name and a contact detail. A blank refutes nothing.
   */
  refuting: DirectoryIdentifier[];
  /**
   * TRUE when a CONCLUSIVE identifier agrees, or when the NAME agrees and a contact detail
   * corroborates it with nothing in the registry refuting it.
   *
   * This is «الاسم وحده لا يكفي» made structural — a verdict carrying `['name']` and nothing
   * else is `isMatch: false`, so the failure her ruling guards against cannot be produced by a
   * caller who forgot a rule.
   *
   * ⚠️ AND IT IS NOT "ANY NON-NAME IDENTIFIER", which is what it said first and what CI step 27
   * refuted with 19 failures: two different companies sharing a switchboard and a mailbox were
   * called one company. See `CONCLUSIVE_IDENTIFIERS`.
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
 * Compare a reference with its separators removed — NOT by its digits alone.
 *
 * An establishment number, a commercial register entry and a licence number are written with
 * every kind of separator a form permits — `12345/2019`, `12345-2019`, `12345 2019` — and a
 * match that depended on the punctuation would miss the same company typed by two people.
 * Arabic-Indic digits are mapped to ASCII, because a register copied from an Arabic document
 * carries ٠١٢٣ and the same number typed on a Latin keyboard does not.
 *
 * ⚠️ LETTERS ARE KEPT, AND THE FIRST VERSION STRIPPED THEM — a latent false positive found by
 * reading the fixture that CI had just failed on. `replace(/\D+/g, '')` collapses every
 * non-digit, so two references differing ONLY in a letter prefix became the same string:
 *
 *     NE1733     CR1733      -> 1733         both       COLLIDED
 *     IL-2019/1  NE-2019/1   -> 20191        both       COLLIDED
 *
 * A reference carrying a letter prefix is ordinary — the e2e fixtures mint exactly that shape,
 * and some registries issue it — so two different companies would have been called one. Keeping
 * the alphanumerics and dropping only the separators answers the original question (punctuation
 * must not matter) without inventing an agreement.
 *
 * ⛔ AND A REFERENCE WITH NO DIGIT AT ALL IS UNUSABLE RATHER THAN ITS OWN LETTERS. Keeping
 * letters reopened the blank-equals-blank hole in disguise: `n/a` and `N/A` would both fold to
 * `NA` and AGREE, making the first two companies with an unfilled register field into the same
 * company. A real reference contains a digit, so one that does not is treated exactly as an
 * empty value is — and `matchDirectoryCandidate` already refuses to compare two empties.
 */
export function canonicalReference(value: string): string {
  const folded = value
    .normalize('NFKC')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .toUpperCase()
    .replace(/[^0-9A-Z؀-ۿ]+/g, '');
  return /[0-9]/.test(folded) ? folded : '';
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

  const conclusive = agreeing.filter((id) =>
    CONCLUSIVE_IDENTIFIERS.includes(id),
  );
  const corroborating = agreeing.filter((id) =>
    CORROBORATING_IDENTIFIERS.includes(id),
  );

  /*
   * 🔴 A CONCLUSIVE IDENTIFIER CAN REFUTE A MATCH, NOT ONLY CONFIRM ONE — AND CI STEP 27
   * TAUGHT ME THAT TOO, ON A SECOND RUN.
   *
   * The tiered rule still failed 7 tests in `insurance-company-registration.e2e-spec.ts`, and its
   * fixture says why: `validCompany()` holds the legal NAME, the PHONE and the EMAIL constant
   * across every registration and varies only the establishment number, the register and the
   * licence. So the name agreed, both contacts agreed, and the matcher called them one company.
   *
   * ⟶ But all THREE registry references DISAGREED, and that is not an absence of evidence — it is
   * evidence of ABSENCE. A national establishment number IS the legal identity of an
   * establishment; two rows that both carry one and carry DIFFERENT ones are different legal
   * persons, whatever their letterhead and their switchboard say.
   *
   * So the registry decides, and the name and contact details only speak when it is silent:
   *
   *   a conclusive identifier AGREES          -> the same company, whatever else differs
   *   a conclusive identifier REFUTES         -> different companies, whatever else agrees
   *   no conclusive identifier is comparable  -> the name plus a corroborating detail decides
   *
   * ⚠️ AGREEMENT BEATS REFUTATION, deliberately. A company holds several licence terms over time
   * and may be re-registered in a new commercial register, so one reference agreeing while another
   * differs is the ordinary history of ONE company — which is why `licenseNumbers` is already an
   * any-shared-number test.
   *
   * ⚠️ AND THE COST IS NAMED: the same company typed twice with ALL THREE references wrong is
   * missed. One typo is still caught by the other two. At all-three-wrong there is no registry
   * evidence of sameness at all, and refusing on a shared name and a shared switchboard is what
   * refused seven legitimate registrations.
   */
  const refuting = CONCLUSIVE_IDENTIFIERS.filter((id) => {
    if (agreeing.includes(id)) return false;
    if (id === 'licenseNumber') {
      // Both sides hold at least one licence number and share none.
      return ourLicences.length > 0 && theirLicences.size > 0;
    }
    const pick = (identity: DirectoryIdentity) =>
      canonicalReference(
        (id === 'nationalEstablishmentNo'
          ? identity.nationalEstablishmentNo
          : identity.commercialRegistrationNo) ?? '',
      );
    const ours = pick(registration);
    const theirs = pick(candidate);
    // BOTH present and different. A blank refutes nothing, exactly as it agrees with nothing.
    return ours.length > 0 && theirs.length > 0 && ours !== theirs;
  });

  return {
    agreeing,
    nameAgrees,
    conclusive,
    refuting: [...refuting],
    isMatch:
      conclusive.length > 0 ||
      (refuting.length === 0 && nameAgrees && corroborating.length > 0),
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
