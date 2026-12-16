import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * MODULE 0-ب — THE EIGHT PROVIDER-MAINTAINED LISTS, READ BY THE SCREENS THAT HAVE TO OFFER THEM.
 *
 * Item (c) seeded eight reference tables and nothing could read them, which is § 1.44's shape: a
 * registration form cannot ask for a legal form, a licensing authority, a country, a city or a bank
 * without the list, so without this route item (d)'s capability would exist and be unreachable by
 * clicking — the defect this repository has measured 33 times.
 *
 * ## WHY ONE ROUTE AND NOT EIGHT
 *
 * The registration screen needs ALL of them to render its first frame. Eight requests would mean
 * eight loading states on one form and eight ways for it to half-arrive; a screen that can show its
 * country picker but not its bank picker is worse than one that waits. They are also small and
 * static — **44 rows across all eight as at 2026-11-06** (Bank 14, City 12, LegalForm 7,
 * RatingAgency 4, Currency 3, BusinessModel 2, Country 1, LicensingAuthority 1), measured by
 * counting the rows on the dev database rather than the seed arrays — so there is nothing to
 * paginate and nothing to filter.
 *
 * The figure carries its date because it moved: this said **43** and a row was added afterwards.
 * It is a sizing argument, not an invariant, so a drift of one does not change the design — but a
 * figure quoted without its as-of point reads as a count somebody can check and fail to reproduce.
 *
 * ## WHY NO `InsuranceLine`
 *
 * The 32-line catalogue is NOT one of these. It already has `GET /insurance-lines`, gated on
 * `insurer.read`, and an office's own additions appear beside the standard list there. Serving it a
 * second time here would be a second answer to "what lines exist", and the two would drift the first
 * time one of them learned about office-added lines.
 */
@Injectable()
export class ReferenceDataService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * All eight, in `displayOrder` then name — a stable order, so a picker does not reorder itself
   * between renders and the provider's own ordering (JOD first in the currency list, Jordan first in
   * the countries) survives to the screen.
   *
   * 🔴 `isActive` IS FILTERED, AND IT IS NEW — message 74 row 7b gave all nine tables the
   * column and row 7e put the filter in every route that feeds a picker, this one included. This
   * paragraph said «THERE IS NO `isActive` ON THESE TABLES» until 2026-12-15 and pointed at
   * `docs/deferred-register.md` row 13, which is the row row 7b closed.
   *
   * ⚠️ AND BOTH CALLERS ARE REGISTRATION FORMS — `/provider-register-office` and
   * `/provider-register-insurer` — so every list here is OFFERED rather than read back. A retired
   * row stays on every record already carrying it and simply stops being offered; nothing resolves
   * a stored value's name through this route, so filtering it cannot blank an existing record. The
   * day something does, it reads the TABLE rather than the picker route.
   */
  /**
   * 🔴 THE BANKS ALONE -- owner decision 197 ruling 4, message 71 item 8.
   *
   * `/payment-channels` asks which BANK a cash/transfer channel is held at, and the field was free
   * text. Message 70 §6 measured why: the product already has the register, and the block was that
   * `GET /reference-data` carries `provider.office.register` -- a PROVIDER code a broker does not
   * hold, so a picker there would 403 on every load (decision 170's own defect).
   *
   * ## ⛔ WHY THIS IS A SECOND ROUTE AND NOT A WIDER GATE ON `all()`
   *
   * Decision 170 ruling 1 says the screen's own permission opens the list it needs; ruling 3 bounds
   * a widened route to what the picker DISPLAYS. `all()` answers with EIGHT vocabularies, and a
   * broker choosing a bank has no business being handed the licensing authorities, the rating
   * agencies, the legal forms and the business models. ⟶ One list, two names, nothing else.
   *
   * ⚠️ AND `all()`'s OWN COMMENT PREDICTED AN ANY-OF GATE -- «it WILL need widening … the gate
   * becomes an ANY-OF». That is right for a caller that needs the eight (item (e) registers an
   * insurance company from the same lists). This caller needs ONE, so the narrow route is the
   * smaller change and the one ruling 3 asks for. The eight-list gate is untouched.
   *
   * ⛔ NO DESCRIPTION, which is a departure from `view()` and is deliberate: the description on a
   * bank is the disclaiming line the owner asked for where a value carries no consequence, and it
   * belongs on a registration screen that explains the whole vocabulary. A payment channel's bank
   * field is one line in a seven-field form.
   *
   * The same `displayOrder` then name ordering as `all()`, so a picker does not reorder itself
   * between renders -- shared rather than restated, because two orderings of one list is two
   * answers to «which bank is first».
   */
  async banks() {
    const rows = await this.prisma.client.bank.findMany({
      // Every route here is a PICKER route, and a picker offers the active rows and nothing else.
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' as const }, { nameEn: 'asc' as const }],
      select: { id: true, code: true, nameEn: true, nameAr: true },
    });
    return rows;
  }

  /**
   * 🔴 THE CURRENCIES, FOR THE PANEL THAT CAPTURES A QUOTATION — message 74 row 7e.
   *
   * The `banks()` shape and the same argument: `/rfqs/[id]`'s quotation panel asks which currency a
   * premium is quoted in, and that field was a free three-letter box because the nine-list route
   * carries a PROVIDER code a broker does not hold. Decision 170 ruling 1.
   *
   * ⚠️ AND THE VALUE IS THE CODE, WHICH IS WHY THIS PICKER SHOWS BOTH HALVES. The api stores a
   * three-letter ISO 4217 code and `QuotationTermsDto` matches `^[A-Za-z]{3}$` — so the option's
   * VALUE is «JOD» where the size bands' and the governorates' is the name. A picker showing the
   * code alone would be the typed box with fewer keystrokes; one showing the name alone could not
   * fill the field. Both, and the code is what travels.
   *
   * ⛔ NO `descriptionAr`. Each currency row carries a long sentence about which legal limits may
   * be measured in it — that belongs on the screen explaining the vocabulary, and ruling 3 bounds
   * this route to what the picker displays: three options beside a premium box.
   */
  /**
   * 🔴 THE COUNTRIES, FOR EVERY SCREEN THAT ASKS A NATIONALITY — message 74 row 7f.
   *
   * This table held ONE row (Jordan) until row 7f, so the customer wizard and the
   * identifier-correction panel both asked a reader to TYPE a two-letter code they had to know —
   * the definition of a known value nobody can recall. It holds ISO 3166-1's 249 now, named in
   * Arabic from CLDR.
   *
   * ⚠️ IT IS THE LONGEST PICKER IN THE PRODUCT, and that is the argument for the narrow
   * route rather than against it: `all()` answers with nine vocabularies, and this caller needs
   * the one with 249 rows in it. Decision 170 ruling 3 bounds a widened route to what the picker
   * DISPLAYS.
   *
   * ⛔ NO `descriptionAr`. Every row but Jordan's carries the same disclaiming sentence, so
   * sending it would be 248 copies of one line down the wire to render under 248 options that do
   * not differ.
   */
  async countries() {
    return this.prisma.client.country.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' as const }, { nameEn: 'asc' as const }],
      select: { id: true, code: true, nameEn: true, nameAr: true },
    });
  }

  /**
   * 🔴 THE LOSS CAUSES, FOR THE FORM THAT NOTIFIES A CLAIM — message 74 row 7g.
   *
   * ⛔ IT CARRIES `descriptionAr`, like the size bands and unlike the banks. Each row's
   * description is where it says the category is for REPORTING and decides no coverage question —
   * which on a claim form is the one thing a reader could get wrong about it, and decision 170
   * ruling 3 bounds this route to what the picker displays. The picker displays it.
   */
  async lossCauses() {
    return this.prisma.client.lossCause.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' as const }, { nameEn: 'asc' as const }],
      select: {
        id: true,
        code: true,
        nameEn: true,
        nameAr: true,
        descriptionAr: true,
      },
    });
  }

  /**
   * 🔴 THE DECLINE REASONS — message 74 row 7h.
   *
   * ⛔ IT CARRIES `descriptionAr`, like the loss causes and unlike the banks: each row's sentence
   * says the reason is recorded for reporting and binds nobody, which on a screen that records
   * why a NAMED COMPANY refused is the thing a reader could most easily take for a judgement.
   */
  async declineReasons() {
    return this.prisma.client.declineReason.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' as const }, { nameEn: 'asc' as const }],
      select: {
        id: true,
        code: true,
        nameEn: true,
        nameAr: true,
        descriptionAr: true,
      },
    });
  }

  /**
   * 🔴 THE RATING AGENCIES **WITH** THEIR SCALES — message 74 row 7i.
   *
   * ⛔ ONE ROUTE AND NOT TWO, which ruling 3 decides rather than convenience: the insurer edit
   * panel draws TWO pickers that are one question — «whose scale, and which grade on it» — and a
   * grade list without its agency is the exact defect this row exists to fix. Two routes would
   * let a screen read one and not the other.
   *
   * ⚠️ AND THE GRADES ARE NESTED UNDER THEIR AGENCY rather than sent flat with a key. A flat
   * list makes the screen do the grouping, and a screen that groups wrongly shows S&P's scale
   * under AM Best's name — which is this row's own defect arriving from the other side.
   */
  async ratingScales() {
    const [agencies, grades] = await Promise.all([
      this.prisma.client.ratingAgency.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: 'asc' as const }, { nameEn: 'asc' as const }],
        select: { id: true, code: true, nameEn: true, nameAr: true },
      }),
      this.prisma.client.financialRating.findMany({
        where: { isActive: true },
        orderBy: [
          { agencyCode: 'asc' as const },
          { displayOrder: 'asc' as const },
        ],
        select: { code: true, agencyCode: true, symbol: true },
      }),
    ]);
    return agencies.map((agency) => ({
      ...agency,
      grades: grades
        .filter((g) => g.agencyCode === agency.code)
        .map((g) => ({ code: g.code, symbol: g.symbol })),
    }));
  }

  async currencies() {
    return this.prisma.client.currency.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' as const }, { nameEn: 'asc' as const }],
      select: { id: true, code: true, nameEn: true, nameAr: true },
    });
  }

  /**
   * 🔴 THE SIZE BANDS ALONE, FOR A BROKER — message 74 row 7b, the `banks()` shape above.
   *
   * `/prospects/new` asks which size band a prospect is, and that field was FREE TEXT because the
   * eight-list route carries a PROVIDER code a broker does not hold. Decision 170 ruling 1: the
   * screen's own permission opens the list the screen needs, and ruling 3 bounds the widened route
   * to what the picker DISPLAYS — one vocabulary, not nine.
   *
   * ⚠️ `isActive` IS FILTERED IN EVERY PICKER ROUTE — `banks()`, `cities()` and `currencies()`
   * too, since message 74 row 7e. It was in this one alone for two rows, which made row 7b's
   * «a reference row is RETIRED, never deleted» true of one of the nine lists: retiring a merged
   * bank or a withdrawn currency went on offering it. A retired row stays on every record already
   * classified under it and simply stops being OFFERED, so the filter belongs in the route the
   * PICKER reads rather than in the table — a report that counts prospects by band still sees
   * them all.
   */
  async businessSizes() {
    return this.prisma.client.businessSize.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' as const }, { nameEn: 'asc' as const }],
      select: {
        id: true,
        code: true,
        nameEn: true,
        nameAr: true,
        descriptionAr: true,
      },
    });
  }

  /**
   * 🔴 THE GOVERNORATES ALONE, FOR A BROKER — message 74 row 7c, the `banks()` shape.
   *
   * ⚠️ TWELVE, AND THAT IS THE WHOLE ARGUMENT. Row 7c: *«a closed governorate list would drop
   * العبدلي» was your reason for leaving it free text»* — and العبدلي is an AREA of Amman, so the
   * objection was to the wrong LEVEL of a two-level answer. Jordan has twelve governorates, `City`
   * has held all twelve since it was seeded, and the area beside it stays typed.
   */
  async cities() {
    return this.prisma.client.city.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' as const }, { nameEn: 'asc' as const }],
      select: { id: true, code: true, nameEn: true, nameAr: true },
    });
  }

  async all() {
    const order = {
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' as const }, { nameEn: 'asc' as const }],
    };
    const [
      countries,
      cities,
      banks,
      currencies,
      licensingAuthorities,
      ratingAgencies,
      legalForms,
      businessModels,
    ] = await Promise.all([
      this.prisma.client.country.findMany(order),
      this.prisma.client.city.findMany(order),
      this.prisma.client.bank.findMany(order),
      this.prisma.client.currency.findMany(order),
      this.prisma.client.licensingAuthority.findMany(order),
      this.prisma.client.ratingAgency.findMany(order),
      this.prisma.client.legalForm.findMany(order),
      this.prisma.client.businessModel.findMany(order),
    ]);

    const view = (rows: ReferenceRow[]) =>
      rows.map((r) => ({
        id: r.id,
        code: r.code,
        nameEn: r.nameEn,
        nameAr: r.nameAr,
        /*
         * The Arabic description. PRESENT ON ALL EIGHT since migration
         * `20261130100000_value_descriptions`, which gave each list its own
         * `*_description_required` CHECK.
         *
         * It was legal forms and business models alone under item (c), in the owner's words: a city,
         * a bank and a country are satisfied by their Arabic NAME. She reversed that on 2026-10-15
         * with a rule pointing the other way — where a value carries NO consequence the description
         * SAYS so, because a person who believes his choice changes the system's behaviour and later
         * finds it does not stops trusting every list after it. So three of the eight now carry a
         * disclaiming line rather than no line, which `reference-tables.spec.ts` enforces.
         *
         * The `in` test stays: it is what makes this view total over eight models whose only shared
         * shape is structural, and removing it would make a list added later fail at runtime rather
         * than render without a description.
         */
        descriptionAr: 'descriptionAr' in r ? (r.descriptionAr ?? null) : null,
      }));

    return {
      countries: view(countries),
      cities: view(cities),
      banks: view(banks),
      currencies: view(currencies),
      licensingAuthorities: view(licensingAuthorities),
      ratingAgencies: view(ratingAgencies),
      legalForms: view(legalForms),
      businessModels: view(businessModels),
    };
  }
}

interface ReferenceRow {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  descriptionAr?: string | null;
}
