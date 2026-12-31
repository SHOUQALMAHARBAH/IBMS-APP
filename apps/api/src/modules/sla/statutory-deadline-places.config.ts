/**
 * 🔴 THE FOUR PLACES FOR THE DEADLINES OF INSTRUCTIONS No. 9 OF 2026, art. 15 — printed page 18.
 *
 * ## ⛔ THIS FILE WAS BUILT FROM THE MODULE PAPER AND THE MODULE PAPER IS WRONG ABOUT TWO OF THEM
 *
 * Message 74 row 8 built these places from module 2 §٤.٥, which lists *«٧ أيامِ عملٍ للتوريد · ٣
 * للمطالبات · ٤٥ يوماً للتجديد · شهرٌ لإشعارِ العميل · ١٥ ساعةَ تدريبٍ سنوياً»*. On 22 December the
 * owner read the result and corrected it by name:
 *
 *   > «Art. 15/ي/2 is the transfer of claim money to the customer, counted from the office's
 *   >  receipt of it from the insurer. Your question still quotes the module paper's wrong
 *   >  wording. Check the row's name, code and clock … and correct the module paper too.»
 *
 * ⚠️ **AND THE CORRECT READING WAS ALREADY IN THIS REPOSITORY, UNUSED.**
 * `docs/legal-deadlines-read-from-instructions-9-2026-12-15.md` was written on 15 December FROM
 * THE PRINTED PAGE IMAGES, and its §ب says exactly this: *«النصّ ليس عن الإبلاغ عن المطالبة؛ هو عن
 * تحويل مبلغها للعميل»*. A paper in `docs/` disagreed with a config for a week and nothing read
 * both. ⟶ The reading document is this file's source now, named per row.
 *
 * ## WHAT THE TWO WRONG ROWS WERE
 *
 *   `CLAIM_NOTIFICATION_TO_INSURER`, clock at `POST /claims`
 *     ⟶ **the wrong ACT entirely.** Art. 15/ي/٢ is «تحويل مبالغ المطالبات المودعة من شركة التأمين
 *       لصالح العميل أو المستفيد» — the office moving money it has RECEIVED. Notifying an insurer
 *       of a claim is a different act with a different clock, and attaching a statutory deadline
 *       to it would have put a regulator's figure on the wrong event for ever.
 *
 *   `CUSTOMER_NOTICE_PERIOD`, no clock, assigned to module 4
 *     ⟶ **the wrong SUBJECT.** Art. 15/ن is «اعلام العميل في حال رغبة شركة التأمين بتجديد عقد
 *       التأمين قبل شهر على الأقل من تاريخ انتهاء عقد التأمين» — the renewal notice, which module
 *       4 (mandates and consents) does not own and the RENEWAL case does. Message 74 row 8
 *       recorded «no act in this product starts this clock», which was true of the act it had
 *       invented and false of the one the article names: a renewal case carries the policy's
 *       expiry date, and the deadline counts BACK from it.
 *
 * ## ⛔ WHAT THIS FILE STILL DOES NOT CONTAIN
 *
 * **Not one figure, not one article number and not one page.** §٤.٥'s own last sentence governs —
 * «وكلُّها قيمٌ من جدولِ م١، لا أرقامٌ هنا» — and the owner's answer of 22 December repeats it:
 * «الإدارة تُدخلها بنفسها من شاشة المزوّد. لا تكتب أيّاً منها». ⟶ What is built is the PLACE: the
 * code a figure will be entered under, its name, and which act starts its clock. The figures, the
 * articles and the printed pages are hers to enter on `/provider-legal-values`.
 *
 * ⚠️ `unitFromThePaper` IS A TRANSCRIPTION AND NOT A CHOICE. It records what the INSTRUMENT says,
 * read off the page images — and the four are no longer in doubt the way §٤.٥ left them: art.
 * 15/ي/١ and 15/ي/٢ both say «أيام عمل», 15/ن says «شهر» and 15/ل says «ساعة سنوياً». ⛔ The screen
 * still asks her to pick the kind beside the figure, because a transcription is evidence and an
 * entry is a decision.
 *
 * ## ⚠️ AND «٤٥ يوماً للتجديد» IS NOT HERE, FOR A REASON §٤.٥ GETS WRONG TOO
 *
 * `RENEWAL_APPLICATION_DUE_DAYS_BEFORE_EXPIRY` already ships with its figure, its article and the
 * page it was read on — and it is the broker's own LICENCE renewal (art. 11, printed page 15). The
 * reading document's own note: the other 45 days, in art. 19/أ/٦, is the INSURER telling the
 * BROKER about a customer's renewal. Two similar figures, two different articles, and neither is
 * art. 15/ن's month.
 */

import type { LegalValueKind } from '@ibms/db';

/** Which act starts this clock, and where that wiring lives — or what is missing. */
export interface DeadlineClock {
  /**
   * The act, in the product's own words. `null` means there is no such act yet — which is a
   * MEASUREMENT recorded here rather than a gap papered over.
   */
  startsAt: string | null;
  /**
   * 🔴 WHICH DIRECTION THE CLOCK RUNS, and art. 15/ن is why this field exists.
   *
   * Three of the four are «within N of the act». The renewal notice is «at least a month BEFORE
   * the policy expires» — the act is in the future and the deadline is counted BACKWARD from it.
   * ⛔ Modelling that as a forward deadline would compute a due date after the thing it is meant
   * to precede, which is a figure that looks right and is the wrong side of the event.
   */
  direction: 'FORWARD_FROM_THE_ACT' | 'BACKWARD_FROM_THE_ACT';
  /**
   * Where the clock is computed, or where the module paper records that it will be.
   * ⛔ Every one of these resolves through `WorkingCalendar.deadlineOn` when it is wired —
   * never through a date arithmetic of its own, which is what module 2 exists to end.
   */
  wiredAt: string;
}

/**
 * ⚠️ THE PRISMA ENUM, imported as a TYPE. `kindFromThePaper` must be a value the entry form can
 * actually select and the column can actually store — a `string` here would let «WORKING-DAYS» or
 * a typo through to a screen that would then select nothing and look like it had defaulted.
 */
export interface StatutoryDeadlinePlace {
  /** The `LegalValue.code` the owner will enter the figure under. */
  code: string;
  /**
   * The deadline's name, from the INSTRUMENT's own wording rather than from §٤.٥'s summary of it.
   * ⛔ Never the figure beside it.
   */
  nameAr: string;
  nameEn: string;
  /**
   * What the INSTRUMENT says about this one's unit, transcribed from the printed page via
   * `docs/legal-deadlines-read-from-instructions-9-2026-12-15.md`.
   *
   * ⚠️ IT WAS `null` FOR THE CLAIMS ROW and is not any more. §٤.٥ says only «٣», and message 74
   * row 8 recorded that absence rather than inheriting the neighbour's unit — which was the right
   * call against the paper it had. The INSTRUMENT says «ثلاثة أيام عمل», and the owner confirmed
   * «Working days» on 22 December.
   */
  unitFromThePaper: string | null;
  /**
   * 🔴 THE SAME UNIT AS A `LegalValueKind` — WALK 2 ROW 55.
   *
   *   > «القيمة القانونية بلا وحدة (٧ ماذا؟)، والنوع يبدأ على «مبلغ بالدينار» حتى لو فُتحت من مهلة»
   *
   * `unitFromThePaper` is a TRANSCRIPTION — «أيام عمل», «شهر», «ساعة سنوياً» — written to be read
   * by a person. The entry form needs the same fact as a value it can select, and matching the
   * Arabic string in the screen would put a second reading of the instrument in the web.
   *
   * ⛔ IT IS NOT DERIVED FROM `unitFromThePaper` BY CODE EITHER. «ساعة سنوياً» is hours PER YEAR —
   * a unit and a period in one phrase — so a string match would have to decide which half it is
   * looking at, and that decision is the transcription's own. ⟶ Both are stated, and
   * `statutory-deadline-places.config.spec.ts` asserts they agree.
   *
   * ⚠️ `null` WHERE THE PAPER STATES NO UNIT, which is `unitFromThePaper`'s own contract: message
   * 74 row 8 recorded that absence rather than inheriting a neighbour's unit, and nothing here
   * changes that. Today all four are stated.
   */
  kindFromThePaper: LegalValueKind | null;
  clock: DeadlineClock;
}

export const STATUTORY_DEADLINE_PLACES: readonly StatutoryDeadlinePlace[] = [
  {
    code: 'REMITTANCE_TO_INSURER',
    nameAr: 'مهلةُ توريدِ القسطِ إلى شركةِ التأمين',
    nameEn: 'Remitting the premium to the insurer',
    // art. 15/ي/١ — «وتحويلها الى حساب شركة التأمين خلال مدة لا تتجاوز … أيام عمل من تاريخ قبضها».
    unitFromThePaper: 'أيام عمل',
    kindFromThePaper: 'WORKING_DAYS',
    clock: {
      startsAt:
        'the office receiving the premium from the customer — the collection the ' +
        'remittance is raised against',
      direction: 'FORWARD_FROM_THE_ACT',
      wiredAt:
        'apps/api/src/modules/finance/money-deadline.service.ts — computed per instalment from ' +
        'the day it was collected, on the office’s working calendar, with the figure read from ' +
        'this register. Shown on /insurer-transfers and counted by the bell. With no figure in ' +
        'force there is no date and the screen says so.',
    },
  },
  {
    /*
     * 🔴 RENAMED FROM `CLAIM_NOTIFICATION_TO_INSURER`, 2026-12-22, BY THE OWNER'S OWN CORRECTION.
     *
     * ⚠️ AND THE CODE IS RENAMED RATHER THAN A SECOND ROW ADDED. No `LegalValue` row has ever
     * been entered under the old code — measured on a database built from nothing — so nothing
     * points at it; leaving it in place beside the right one would offer the owner two rows for
     * one article and let a figure be entered under the wrong act.
     */
    code: 'CLAIM_MONEY_TO_CUSTOMER',
    nameAr: 'مهلةُ تحويلِ مبلغِ المطالبةِ إلى العميلِ أو المستفيد',
    nameEn: 'Transferring the claim money to the customer or beneficiary',
    // art. 15/ي/٢ — «خلال مدة لا تتجاوز … أيام عمل من تاريخ استلامها».
    unitFromThePaper: 'أيام عمل',
    kindFromThePaper: 'WORKING_DAYS',
    clock: {
      startsAt:
        'the office RECEIVING the settlement amount from the insurer — ⛔ not the claim ' +
        'notification, which is a different act and was this row’s clock until 2026-12-22',
      direction: 'FORWARD_FROM_THE_ACT',
      wiredAt:
        'apps/api/src/modules/finance/claim-money.service.ts — the last day is computed when the ' +
        'money is recorded as received, on the office’s working calendar, with the figure read ' +
        'from this register. Shown on /refunds and counted by the bell.',
    },
  },
  {
    /*
     * 🔴 RENAMED FROM `CUSTOMER_NOTICE_PERIOD`, 2026-12-22. The old name named no act in the
     * instrument: «إشعار العميل» could be any notice, and message 74 row 8 therefore recorded
     * that no act starts it and sent it to module 4. Art. 15/ن names the act exactly.
     */
    code: 'RENEWAL_INTENT_NOTICE_TO_CUSTOMER',
    nameAr: 'مهلةُ إعلامِ العميلِ برغبةِ الشركةِ في تجديدِ العقد',
    nameEn: 'Telling the customer the insurer wishes to renew',
    // art. 15/ن — «قبل شهر على الأقل من تاريخ انتهاء عقد التأمين».
    unitFromThePaper: 'شهر',
    kindFromThePaper: 'MONTHS',
    clock: {
      startsAt:
        'the policy’s EXPIRY date, on the renewal case — the deadline falls at least this long ' +
        'BEFORE it',
      direction: 'BACKWARD_FROM_THE_ACT',
      wiredAt:
        'apps/api/src/modules/renewal/renewal-rules.config.ts (module 18 item 3) — a renewal ' +
        'case carries the policy and therefore its expiry, which is the date this counts back ' +
        'from; the row is seeded since module 18 and the last day is computed on every read. ' +
        '⚠️ MEASURED ' +
        '2026-12-22: message 74 row 8 recorded «no act in this product starts this clock», ' +
        'which was true of the act it had invented («the office told THIS customer») and false ' +
        'of the one art. 15/ن names.',
    },
  },
  {
    code: 'ANNUAL_TRAINING_HOURS',
    nameAr: 'ساعاتُ التدريبِ السنوية',
    nameEn: 'Annual training hours',
    // art. 15/ل — «لا تقل مدتها عن … ساعة سنوياً».
    unitFromThePaper: 'ساعة سنوياً',
    /*
     * ⚠️ `HOURS`, AND THE TRANSCRIPTION SAYS «ساعة سنوياً» — HOURS PER YEAR.
     *
     * The unit of the FIGURE is hours; «سنوياً» is the period it is measured over, and this row's
     * own clock note already records that it is a quantity within a year rather than a span from
     * an act. ⛔ So `YEARS` would be the period mistaken for the unit, and that is exactly why the
     * two fields are both stated rather than one derived from the other by a string match.
     */
    kindFromThePaper: 'HOURS',
    clock: {
      startsAt: null,
      /*
       * ⚠️ AND THIS ONE IS NOT A DEADLINE AT ALL, which the owner confirmed on 22 December
       * («yours: correct»). It is a QUANTITY to be met within a year, not a span counted from an
       * act — so `WorkingCalendar.deadlineOn` is the wrong instrument and wiring it there would
       * produce a due date for something that has none. ⛔ It keeps its place in the legal table,
       * because it is a figure the instrument states and the office is measured against.
       */
      direction: 'FORWARD_FROM_THE_ACT',
      wiredAt:
        'docs/modules/module-12-complaints-and-regulatory-returns.md — which the module index ' +
        'gives «عدّادُ التدريب» to. ⚠️ A quantity per YEAR rather than a span from an act, so it ' +
        'takes no `deadlineOn` clock at all.',
    },
  },
  {
    // MODULE 9 item 3.
    code: 'COMMISSION_FROM_INSURER',
    nameAr: 'مهلةُ دفعِ شركةِ التأمينِ عمولةَ الوسيط',
    nameEn: 'The insurer paying the broker’s commission',
    // art. 19/أ/٢ — «خلال فترة لا تتجاوز … أيام عمل من نهاية الشهر الذي تم خلاله دفع أقساط التأمين».
    unitFromThePaper: 'أيام عمل',
    kindFromThePaper: 'WORKING_DAYS',
    clock: {
      startsAt:
        'the END of the month in which the premium was paid and, for a life annuity, its free look ended',
      direction: 'FORWARD_FROM_THE_ACT',
      wiredAt:
        'apps/api/src/modules/commission/commission-due.service.ts — computed for each line of the ' +
        'commission ledger on the INSURER’s working calendar, with the figure read from this register. ' +
        'Shown on /commission. With no figure in force there is no date and the screen says so.',
    },
  },
  {
    // MODULE 9 item 3 — Instructions 4/2011 on life annuities, issued under the insurance law of 1999.
    code: 'FREE_LOOK_LIFE_ANNUITY',
    nameAr: 'مدّةُ شرطِ النظرةِ غيرِ المقيَّدةِ لوثائقِ دفعاتِ الحياة',
    nameEn: 'The free-look period of a life annuity',
    // art. 8/أ/١ — «وخلال مدة لا تتجاوز … أيام من تاريخ» concluding the contract.
    unitFromThePaper: 'أيام',
    kindFromThePaper: 'CALENDAR_DAYS',
    clock: {
      startsAt: 'the day a life-annuity contract was concluded',
      direction: 'FORWARD_FROM_THE_ACT',
      wiredAt:
        'apps/api/src/modules/commission/commission-due.service.ts — no commission of a life annuity is ' +
        'due before it ends. With no figure in force such a line has no date and the screen says so.',
    },
  },
];

export const STATUTORY_DEADLINE_CODES: readonly string[] =
  STATUTORY_DEADLINE_PLACES.map((p) => p.code);
