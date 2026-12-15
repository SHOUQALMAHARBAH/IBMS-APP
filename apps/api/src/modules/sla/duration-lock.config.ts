/**
 * WHICH DURATIONS AN OFFICE MAY CHANGE — OWNER DECISION 137, message 73 row 15.
 *
 * Her ruling: a duration whose source cites a legal ARTICLE is read-only; a duration resting on
 * our own standard is the office's to set.
 *
 * ## 🔴 THE MEASUREMENT THAT MAKES THIS ROW HONEST, AND IT IS NOT WHAT THE SCREEN SAID
 *
 * `SLA_POLICY_SOURCES` holds 20 entries: **12 REGULATORY, 5 INTERNAL_POLICY, 3 OPERATIONAL**. And
 * of the twelve REGULATORY, **not one cites a statute** — every `sourceDocument` is a `PRIV-STD-*`
 * or `PRIV-SOP-*`, which are the office's own privacy-management documents.
 *
 * ⟶ So `/sla-policies`' own intro was over-claiming for twelve rows: *«"تنظيمي" يعني أنّ هناك نصاً
 *   قانونياً يوجبها ويُذكر مرجعه»* — a legal text requires it and its reference is given. What is
 *   actually given is an internal standard's section number. **A compliance officer was being told
 *   twelve deadlines are legally required when the citation is the office's own document.**
 *
 * ⟶ AND NOTHING IS LOCKED TODAY, which is the honest consequence rather than a gap. Decision 137
 *   locks what cites an article; nothing cites one; so every duration is the office's until
 *   somebody records a real article against one. ⛔ Locking the twelve anyway — because they look
 *   regulatory — would be the over-claim again, enforced this time.
 *
 * ## ⛔ WHY A DOCUMENT LIST AND NOT A SUBSTRING TEST
 *
 * `sla-policy-source.config.ts`'s own header records what a substring match did to this very data
 * set: a citation reading «no independent PRIV-SOP figure identified» was read as a citation by a
 * «mentions PRIV-SOP» test, and the SLA was stamped regulatory on a NEGATION. ⟶ The instruments
 * that carry articles are NAMED. A document not on this list is not a statute, which is the safe
 * direction: under-claiming is recoverable and over-claiming is what a regulator takes issue with.
 */

/**
 * The instruments whose text carries ARTICLES — the law and the regulator's own instructions.
 *
 * ⛔ `PRIV-STD-*`, `PRIV-SOP-*` and the Governing Policy are NOT here, and that is the whole
 * measurement: they are the office's own management system, written by the office, and a figure
 * resting on one is a figure the office may change. Calling them statute would lock twelve
 * deadlines against the people who wrote them.
 */
const STATUTE_INSTRUMENTS = [
  // Jordan's Personal Data Protection Law.
  /\bPDPL\b/i,
  /قانون\s+حماية\s+البيانات/,
  // The Central Bank's insurance instructions.
  /CBJ\s+Instructions/i,
  /تعليمات\s+البنك\s+المركزي/,
] as const;

/** An article reference inside a citation: «art. 15/d», «المادة ١٥/د», «Article 22». */
const ARTICLE = /(?:\bart(?:icle)?\.?\s*|المادة\s*)([0-9٠-٩]+[^\s,;]*)/i;

export interface DurationLock {
  /**
   * TRUE when this duration's source names a statute article — decision 137, read-only.
   *
   * ⚠️ MEASURED FALSE FOR EVERY SHIPPED ROW TODAY. That is not an unfinished build: nothing in
   * `SLA_POLICY_SOURCES` cites an article, so nothing is locked, and the day somebody records one
   * the lock applies without a code change.
   */
  locked: boolean;
  /** The article, for the sentence beside the figure. NULL when nothing is locked. */
  article: string | null;
}

/**
 * Is this duration the office's to change?
 *
 * ⛔ IT READS THE CITATION, NOT THE CLASSIFICATION. `sourceType: 'REGULATORY'` is a judgement
 * somebody recorded about where a figure came from; an ARTICLE is a thing that either appears in
 * the citation or does not. Decision 137 turns on the second, and keying the lock on the first
 * would make «we classified this regulatory» enough to take a figure away from the office that
 * wrote it.
 */
export function durationLockOf(source: {
  sourceDocument: string | null;
  sourceSection: string | null;
  sourceReference: string | null;
}): DurationLock {
  const text = [
    source.sourceDocument,
    source.sourceSection,
    source.sourceReference,
  ]
    .filter((part): part is string => part !== null && part.length > 0)
    .join(' ');

  if (text.length === 0) return { locked: false, article: null };
  if (!STATUTE_INSTRUMENTS.some((pattern) => pattern.test(text))) {
    return { locked: false, article: null };
  }

  /*
   * ⚠️ THE INSTRUMENT ALONE IS NOT ENOUGH. «PDPL» names a law and does not say which article
   * requires this figure, and decision 137's lock is about a figure the TEXT states — so a
   * citation naming the law with no article leaves the duration the office's, and says so.
   */
  const article = ARTICLE.exec(text);
  if (!article) return { locked: false, article: null };

  return { locked: true, article: article[0].trim() };
}
