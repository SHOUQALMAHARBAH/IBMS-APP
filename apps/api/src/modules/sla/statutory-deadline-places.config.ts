/**
 * 🔴 MODULE 2 §٤.٥ — THE PLACE FOR EACH DEADLINE THE PAPER SAYS «تنزل». Message 74 row 8.
 *
 * §٤.٥, verbatim: *«**المُهَلُ اللي تنزل:** ٧ أيامِ عملٍ للتوريد · ٣ للمطالبات · ٤٥ يوماً
 * للتجديد · شهرٌ لإشعارِ العميل · ١٥ ساعةَ تدريبٍ سنوياً. **وكلُّها قيمٌ من جدولِ م١، لا أرقامٌ
 * هنا.**»*
 *
 * ## ⛔ WHAT THIS FILE DOES **NOT** CONTAIN
 *
 * **Not one figure and not one article number.** §٤.٥'s last sentence is the whole instruction —
 * «قيمٌ من جدولِ م١، لا أرقامٌ هنا» — and message 74's own brief repeats it: the coordinator reads
 * the figures off the page images and the OWNER enters them on the provider's legal-values screen.
 * ⟶ What is built here is the PLACE: the code a figure will be entered under, what it is called,
 *   and which act starts its clock. A file that also carried «7» would be the thing §٤.٥ forbids,
 *   and would be the second home that makes the owner's entry pointless.
 *
 * ## ⚠️ AND THE **KIND** IS NOT ASSERTED EITHER, WHICH IS THE SUBTLER HALF
 *
 * A unit is not a figure, and §٤.٥ does state units — «أيام عمل», «يوماً», «شهرٌ», «ساعةَ». So
 * three of the four could carry a kind. **The fourth could not**: «٣ للمطالبات» follows «٧ أيامِ
 * عملٍ للتوريد» and says only «٣». Whether those three are WORKING days or calendar days is the
 * difference between a Thursday and a Sunday on a Jordanian week, and the paper does not settle it.
 *
 * ⟶ So `unitFromThePaper` records what §٤.٥ says — INCLUDING that it says nothing for the claims
 *   row — and the KIND is the owner's to choose with the figure, on the same screen, in the same
 *   act. ⛔ Guessing «probably working days, like the one before it» is exactly the inference a
 *   legal register exists to prevent, and it would be invisible once entered.
 *
 * ## ⚠️ AND «٤٥ يوماً للتجديد» IS NOT HERE, BECAUSE IT ALREADY HAS ITS PLACE
 *
 * `RENEWAL_APPLICATION_DUE_DAYS_BEFORE_EXPIRY` is seeded with its figure, its article and the
 * printed page it was read on. §٤.٥ names five deadlines and four of them need a place; a fifth
 * row here would be a second home for a figure that already has one.
 */

/** Which act starts this clock, and where that wiring lives — or what is missing. */
export interface DeadlineClock {
  /**
   * The act, in the product's own words. `null` means there is no such act yet — which is a
   * MEASUREMENT recorded here rather than a gap papered over.
   */
  startsAt: string | null;
  /**
   * Where the clock is computed, or where the module paper records that it will be.
   * ⛔ Every one of these resolves through `WorkingCalendar.deadlineOn` when it is wired —
   * never through a date arithmetic of its own, which is what module 2 exists to end.
   */
  wiredAt: string;
}

export interface StatutoryDeadlinePlace {
  /** The `LegalValue.code` the owner will enter the figure under. */
  code: string;
  /** Her own word for the deadline, sliced from §٤.٥. ⛔ Never the figure beside it. */
  nameAr: string;
  nameEn: string;
  /**
   * What §٤.٥ says about this one's UNIT, quoted. ⛔ `null` where it says nothing, which is a
   * fact about the paper and not an omission here.
   */
  unitFromThePaper: string | null;
  clock: DeadlineClock;
}

export const STATUTORY_DEADLINE_PLACES: readonly StatutoryDeadlinePlace[] = [
  {
    code: 'REMITTANCE_TO_INSURER',
    nameAr: 'مهلةُ التوريد',
    nameEn: 'Remittance to the insurer',
    // «٧ أيامِ عملٍ للتوريد» — the unit is stated; the figure is the owner's to enter.
    unitFromThePaper: 'أيام عمل',
    clock: {
      startsAt: 'the collection the remittance is raised against',
      wiredAt:
        'docs/modules/module-08-collection-remittance-trust-account.md — that module owns the act, ' +
        'and §٤.٥’s own rule is that the figure comes from the legal-values table rather ' +
        'than from that module. Nothing computes this deadline today.',
    },
  },
  {
    code: 'CLAIM_NOTIFICATION_TO_INSURER',
    nameAr: 'مهلةُ المطالبات',
    nameEn: 'Claim notification to the insurer',
    /*
     * ⛔ NULL, AND THIS IS THE ROW THE WHOLE «no figures here» RULE IS BEST READ THROUGH. §٤.٥
     * says «٣ للمطالبات» and nothing else: the «أيام عمل» two items earlier governs that item,
     * not this one. Working days and calendar days are a Thursday against a Sunday on a Jordanian
     * week, and inheriting the neighbour's unit is the inference a legal register exists to stop.
     */
    unitFromThePaper: null,
    clock: {
      startsAt: 'the claim notification (`POST /claims`)',
      wiredAt:
        'apps/api/src/modules/claim/claim.service.ts — the act EXISTS and already stamps its own ' +
        'follow-up threshold; the statutory deadline attaches to the same write once the figure ' +
        'and its unit are entered.',
    },
  },
  {
    code: 'CUSTOMER_NOTICE_PERIOD',
    nameAr: 'مهلةُ إشعارِ العميل',
    nameEn: 'Notice period to the customer',
    // «شهرٌ لإشعارِ العميل» — a month; the figure and what a «month» counts as are the owner's.
    unitFromThePaper: 'شهر',
    clock: {
      startsAt: null,
      /*
       * ⚠️ MEASURED 2026-12-16: there is no act in this product that starts a customer-notice
       * clock. Notices are published per office (`/privacy-notices`) and consent is captured per
       * touchpoint; neither is «the office told this customer, and a month runs from then».
       * ⛔ Inventing one to give the clock somewhere to live would be a deadline against an event
       * nobody records.
       */
      wiredAt:
        'docs/modules/module-04-mandates-consents-and-channel.md — recorded there as the module ' +
        'that will own the act. Measured 2026-12-16: no act in this product starts this clock ' +
        'today.',
    },
  },
  {
    code: 'ANNUAL_TRAINING_HOURS',
    nameAr: 'ساعاتُ التدريبِ السنوية',
    nameEn: 'Annual training hours',
    // «١٥ ساعةَ تدريبٍ سنوياً» — hours a year.
    unitFromThePaper: 'ساعة سنوياً',
    clock: {
      startsAt: null,
      /*
       * ⚠️ AND THIS ONE IS NOT A DEADLINE AT ALL, which is worth saying rather than forcing.
       * «١٥ ساعةَ تدريبٍ سنوياً» is a QUANTITY to be met within a year, not a span counted from an
       * act — so `WorkingCalendar.deadlineOn` is the wrong instrument for it and wiring it there
       * would produce a due date for something that has none. ⛔ It keeps its place in the legal
       * table (it is a figure the instrument states and the office is measured against) and takes
       * no clock.
       */
      wiredAt:
        'docs/modules/module-12-complaints-and-regulatory-returns.md — which the module index ' +
        'gives «عدّادُ التدريب» to. ⚠️ A quantity per YEAR rather than a span from an act, so it ' +
        'takes no `deadlineOn` clock at all.',
    },
  },
];

export const STATUTORY_DEADLINE_CODES: readonly string[] =
  STATUTORY_DEADLINE_PLACES.map((p) => p.code);
