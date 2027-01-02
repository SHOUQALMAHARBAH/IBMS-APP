'use client';

import { useEffect, useState } from 'react';
import { Button, Field, Select, TextInput } from '../ui';
import { FieldError } from '../ui/Field';
import {
  STRUCTURE_LABEL_KEY,
  updateInsurer,
  type Insurer,
  type InsurerStructure,
  type UpdateInsurerInput,
} from '../../lib/insurer/insurer-api';
import type { InsuranceLine } from '../../lib/insurer/insurance-line-api';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate } from '../../lib/i18n/format';
import { sectionStyle } from '../lead/lead.styles';
import { editActionsStyle, editIntroStyle } from './insurer.styles';
import { actionErrorText } from '../../lib/i18n/action-error';
import { DateInput, Form } from '../../components/ui';
import { PickList } from '../ui/PickList';
import { InsurerLinesPick } from './InsurerLinesPick';
import {
  listRatingScales,
  type RatingScale,
} from '../../lib/provider/office-registration-api';
import { insurerCheckboxRowStyle, insurerFieldLabelStyle } from './insurer.styles';
import { restDayWords, WEEKDAY_KEYS } from '../../lib/calendar/weekday-words';
import { offeredRows, withHeld } from '../../lib/reference/stopped';

/**
 * CORRECTING AN INSURER RECORD — the first and only caller of `updateInsurer`.
 *
 * ## The defect this closes, measured rather than argued
 *
 * `updateInsurer` has existed, with its route and its permission, and NOTHING in `apps/web` called
 * it. So the office could not edit an insurer record at all. The sharpest consequence was already
 * recorded on the detail page beside the rating: `clearFinancialStrengthRating` could remove the
 * office's own solvency judgement and no screen could put one back — a one-way door on a field that
 * feeds placement decisions.
 *
 * Both reachability gates counted `PATCH /insurers/:id` as REACHED the whole time, because each reads
 * the path and verb out of every resolvable client call including the one inside the helper's own
 * declaration. That blind spot is a declared number in both gates now (`dead_helpers.py`), and this
 * panel is what takes this route out of it.
 *
 * ## Why it is a panel on `/insurers/[id]` and not `/insurers/[id]/edit`
 *
 * Because a new route needs a page heading and an intro, and no Arabic for either ships. The standing
 * rule is that no Arabic word is invented — it is sliced from a string already shipping, or it is the
 * owner's. In place, the panel reuses THE DETAIL VIEW'S OWN labels verbatim — the same words the
 * reader saw a moment before pressing Edit — falling back to `/insurers/new`'s only where the detail
 * view has none (the two legal names, the two contact e-mails, the rating's as-of date), plus
 * `commonEdit`, `commonSave` and `commonCancel`. **This screen adds no new string in either
 * language.** A separate route would have required asking for two sentences to deliver a control
 * whose words already existed.
 *
 * CORRECTED while building: the first version borrowed `/insurers/new`'s labels throughout, which
 * pointed ONE label at TWO fields twice over (`insNewPhoneLabel` at both phone numbers,
 * `insNewRfqContactLabel` at both the RFQ contact and the underwriter desk). Playwright's strict
 * mode caught it as a `getByLabel` resolving to two inputs. Reusing a label is only free where the
 * two fields are the same fact — see the omitted `rfqContactPhone` below for the case where they are
 * not.
 *
 * It also inherits the detail page's loading, error and permission scaffolding rather than restating
 * it, and reuses `insurer.update` — the code the clear control beside it already asks for. No role is
 * granted anything.
 *
 * ## IT SENDS A DIFF, AND THE REASON IS THE DTO
 *
 * Only fields whose trimmed value actually CHANGED are sent. Not an optimisation: `UpdateInsurerDto`
 * validates each optional field when present, so `companyEmail: ''` is a 400 from `@IsEmail()` and
 * `companyWebsite: ''` a 400 from `@IsUrl()`. Sending the whole form would therefore refuse any
 * record with a blank optional field — i.e. almost all of them.
 *
 * AND AN OPTIONAL BOX THAT WAS EMPTIED IS SENT AS `null`, which the api stores as «none» (owner
 * decision 144: emptying a box empties its value). `CLEARABLE` names them; the company's name, phone
 * and e-mail are required and are not among them, and the rating has its own control —
 * `DELETE :id/financial-strength-rating`, which removes the rating and its date together.
 *
 * ## THE RATING AND ITS DATE MOVE TOGETHER, enforced here as well as in the database
 *
 * `Insurer_rating_carries_its_date` is a CHECK — both columns or neither — and it is about the MERGED
 * row after a PATCH, which is why the DTO cannot express it and `InsurerService` re-checks it. The
 * form-level twin is the mutual `required` below: typing one makes the other required, so the refusal
 * that names both fields is unreachable from this screen rather than merely survivable.
 */

/** Every scalar this panel edits, as strings — a form holds text, not numbers. */
interface Draft {
  legalName: string;
  legalNameAr: string;
  structure: string;
  companyPhone: string;
  companyEmail: string;
  companyWebsite: string;
  companyCorrespondenceAddress: string;
  rfqContactName: string;
  rfqContactEmail: string;
  claimsContactName: string;
  claimsContactEmail: string;
  underwriterContact: string;
  brokerRelationsName: string;
  brokerRelationsEmail: string;
  brokerRelationsPhone: string;
  creditTermsDays: string;
  /** Row 7i — whose scale the grade is on. */
  ratingAgencyId: string;
  financialStrengthRating: string;
  financialStrengthRatingAsOf: string;
}

function draftFrom(insurer: Insurer): Draft {
  return {
    // The company's own name. `name`/`nameAr` are what the detail page renders; the PATCH field
    // names are `legalName`/`legalNameAr`, which is the same fact under the wire's own spelling.
    legalName: insurer.name ?? '',
    legalNameAr: insurer.nameAr ?? '',
    structure: insurer.structure ?? '',
    companyPhone: insurer.companyPhone ?? '',
    companyEmail: insurer.companyEmail ?? '',
    companyWebsite: insurer.companyWebsite ?? '',
    companyCorrespondenceAddress: insurer.companyCorrespondenceAddress ?? '',
    rfqContactName: insurer.rfqContactName ?? '',
    rfqContactEmail: insurer.rfqContactEmail ?? '',
    claimsContactName: insurer.claimsContactName ?? '',
    claimsContactEmail: insurer.claimsContactEmail ?? '',
    underwriterContact: insurer.underwriterContact ?? '',
    brokerRelationsName: insurer.brokerRelationsName ?? '',
    brokerRelationsEmail: insurer.brokerRelationsEmail ?? '',
    brokerRelationsPhone: insurer.brokerRelationsPhone ?? '',
    creditTermsDays:
      insurer.creditTermsDays === null ? '' : String(insurer.creditTermsDays),
    ratingAgencyId: insurer.ratingAgencyId ?? '',
    financialStrengthRating: insurer.financialStrengthRating ?? '',
    /*
     * ⛔ ITEM 14 DOES NOT TOUCH THIS ONE, AND THE NEAR-MISS IS WORTH THE COMMENT.
     * This value feeds a `<DateInput>` (line ~326), and a date input accepts ONLY
     * `yyyy-mm-dd`. Running it through `formatDate` would hand the browser «5/12/2026», which it
     * silently rejects — the field would render EMPTY and the officer's stored date would look
     * unset. An ISO slice is never a date ON A SCREEN; it is exactly right in an input's value.
     */
    financialStrengthRatingAsOf:
      insurer.financialStrengthRatingAsOf === null
        ? ''
        : insurer.financialStrengthRatingAsOf.slice(0, 10),
  };
}

/** The boxes the register may leave empty: emptying one empties what is stored. */
const CLEARABLE: ReadonlySet<keyof Draft> = new Set([
  'legalNameAr',
  'companyWebsite',
  'companyCorrespondenceAddress',
  'rfqContactName',
  'rfqContactEmail',
  'claimsContactName',
  'claimsContactEmail',
  'underwriterContact',
  'brokerRelationsName',
  'brokerRelationsEmail',
  'brokerRelationsPhone',
  'creditTermsDays',
]);

const STRUCTURES: InsurerStructure[] = [
  'CONVENTIONAL',
  'TAKAFUL',
  'TAKAFUL_WINDOW',
];

export function InsurerEditPanel({
  insurer,
  lines,
  onSaved,
  onCancel,
}: {
  insurer: Insurer;
  lines: InsuranceLine[];
  onSaved: (updated: Insurer) => void;
  onCancel: () => void;
}) {
  const { t, language } = useLanguage();
  const [draft, setDraft] = useState<Draft>(() => draftFrom(insurer));
  const [lineIds, setLineIds] = useState<string[]>(() =>
    insurer.linesOffered.map((l) => l.id),
  );
  /*
   * MODULE 5 PART 1 — THE COMPANY'S REST DAYS. Seven tick boxes, the shape and the seven words
   * `/settings/working-calendar` already ships for the OFFICE's own week. ⚠️ An insurer with none
   * recorded falls back to the office's days when its response time is counted, and the detail
   * page says so; ticking nothing here leaves it that way.
   */
  /** The week the company wrote on its own card: this office's own is not used while it stands. */
  const statedByCompany = insurer.linkedCompany?.restDays ?? [];
  const [restDays, setRestDays] = useState<number[]>(() => [...insurer.restDays]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set =
    <K extends keyof Draft>(key: K) =>
    (value: string) =>
      setDraft((prev) => ({ ...prev, [key]: value }));

  const original = draftFrom(insurer);
  const originalLineIds = insurer.linesOffered.map((l) => l.id);

  /* The rating and its date are mutually required — the form-level twin of the database CHECK. */
  /** MESSAGE 74 ROW 7i — the four agencies with their own scales. `null` is «not asked yet». */
  const [scales, setScales] = useState<RatingScale[] | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setScales(await listRatingScales());
      } catch {
        // ⛔ FALLS BACK TO THE TYPED BOX, the `bankName` call: a rating a reader cannot record at
        // all is worse than one recorded without its agency, which is the state before this row.
        setScales([]);
      }
    })();
  }, []);

  const ratingTyped = draft.financialStrengthRating.trim() !== '';
  const asOfTyped = draft.financialStrengthRatingAsOf.trim() !== '';

  function changedPayload(): UpdateInsurerInput {
    const body: Record<string, unknown> = {};
    for (const key of Object.keys(draft) as (keyof Draft)[]) {
      const next = draft[key].trim();
      if (next === original[key].trim()) continue;
      if (next === '') {
        if (CLEARABLE.has(key)) body[key] = null;
        continue;
      }
      if (key === 'creditTermsDays') {
        const parsed = Number(next);
        if (!Number.isFinite(parsed)) continue;
        body[key] = parsed;
        continue;
      }
      body[key] = next;
    }
    const sameLines =
      lineIds.length === originalLineIds.length &&
      lineIds.every((id) => originalLineIds.includes(id));
    // An EMPTY selection is sent, unlike an empty text field: `lineIds: []` is a value the DTO
    // accepts and it means "this insurer offers none", which is a real state an office may record.
    if (!sameLines) body.lineIds = lineIds;
    const sameRestDays =
      restDays.length === insurer.restDays.length &&
      restDays.every((d) => insurer.restDays.includes(d));
    if (!sameRestDays) body.restDays = restDays;
    return body as UpdateInsurerInput;
  }

  const payload = changedPayload();
  const nothingChanged = Object.keys(payload).length === 0;

  /**
   * 🔴 MESSAGE 74 ROW 7i — THE AGENCY MOVED AND THE GRADE DID NOT COME WITH IT.
   *
   * Changing the agency clears the grade in the FORM and cannot clear it on the SERVER:
   * `changedPayload` reads a blank grade as «leave it alone», because clearing a rating is its own
   * route. So saving here would
   * store the NEW agency beside the OLD agency's symbol: «Aaa» under Fitch, a grade on a scale
   * that does not contain it, and it would survive because the api stores the symbol as a string.
   *
   * ⛔ Blocked rather than quietly sent, and ⛔ not «fixed» by sending the blank: that would
   * reach the api as a 400 about a field the reader did not touch.
   */
  const rescaleNeeded =
    draft.ratingAgencyId !== original.ratingAgencyId &&
    original.financialStrengthRating.trim() !== '' &&
    draft.financialStrengthRating.trim() === '';

  function submit() {
    setSaving(true);
    setError(null);
    void (async () => {
      try {
        onSaved(await updateInsurer(insurer.id, payload));
      } catch (err) {
        setError(actionErrorText(err, t, 'insNewError'));
      } finally {
        setSaving(false);
      }
    })();
  }

  const textField = (
    key: keyof Draft,
    labelKey: Parameters<typeof t>[0],
    // MESSAGE 74 ROW 7j — a CLOSED union, so `tsc` is what keeps `date` out of the branch
    // below rather than a comment somebody has to re-check. ⛔ `'date'` goes to `DateInput`.
    type?: 'text' | 'email' | 'number' | 'tel' | 'date',
  ) => (
    <Field label={t(labelKey)}>
      {(props) =>
        type === 'date' ? (
          <DateInput
            {...props}
            value={draft[key]}
            onChange={(e) => set(key)(e.target.value)}
          />
        ) : (
          <TextInput
            {...props}
            type={type}
            value={draft[key]}
            onChange={(e) => set(key)(e.target.value)}
          />
        )
      }
    </Field>
  );

  return (
    /*
     * WALK 37 — `Form`, so the two conditionally-required rating fields refuse in Arabic. ⛔ The
     * `required` here is a PAIR rule — a rating typed without its date, or the reverse — so the
     * browser's bubble fired on a box the reader had deliberately left alone, in English, with
     * no word about the other one.
     */
    <Form
      labels={{
        financialStrengthRating: t('insDetailRatingLabel'),
        financialStrengthRatingAsOf: t('insNewRatingAsOfLabel'),
      }}
      style={sectionStyle}
      data-insurer-edit-panel=""
      onValidSubmit={() => {
        submit();
      }}
    >
      <h2>{t('insDetailCompanyHeading')}</h2>

      {textField('legalName', 'insNewLegalNameLabel')}
      {textField('legalNameAr', 'insNewLegalNameArLabel')}

      <Field label={t('insDetailStructureLabel')}>
        {(props) => (
          <Select
            {...props}
            value={draft.structure}
            onChange={(e) => set('structure')(e.target.value)}
          >
            <option value="">{t('insNewStructureChoose')}</option>
            {STRUCTURES.map((s) => (
              <option key={s} value={s}>
                {t(STRUCTURE_LABEL_KEY[s])}
              </option>
            ))}
          </Select>
        )}
      </Field>

      {textField('companyPhone', 'insDetailPhoneLabel')}
      {textField('companyEmail', 'insDetailEmailLabel', 'email')}
      {textField('companyWebsite', 'insDetailWebsiteLabel')}
      {textField('companyCorrespondenceAddress', 'insDetailAddressLabel')}
      {/* ⛔ TICK BOXES AND NOT A `Field` — a checkbox reads as its label's subject only when the
          words sit beside it, which is the call `/settings/working-calendar` records. */}
      {statedByCompany.length > 0 ? (
        <div data-insurer-rest-days="by-company">
          <strong>{t('insDetailRestDaysLabel')}</strong>
          <p style={editIntroStyle}>
            {t('m19OiRestDaysByCompany', {
              الأيام: restDayWords(statedByCompany, t),
            })}
          </p>
        </div>
      ) : (
        <fieldset data-insurer-rest-days="">
          <legend>{t('insDetailRestDaysLabel')}</legend>
          <p style={editIntroStyle}>{t('insRestDaysHint')}</p>
          {WEEKDAY_KEYS.map((key, day) => (
            <label key={key} style={insurerCheckboxRowStyle}>
              <input
                type="checkbox"
                name={`restDay-${day}`}
                checked={restDays.includes(day)}
                onChange={(e) =>
                  setRestDays((prev) =>
                    e.target.checked
                      ? [...prev, day].sort((a, b) => a - b)
                      : prev.filter((d) => d !== day),
                  )
                }
              />
              {t(key)}
            </label>
          ))}
        </fieldset>
      )}

      <InsurerLinesPick
        lines={withHeld(lines, insurer.linesOffered)}
        value={lineIds} onChange={setLineIds} />

      <h2>{t('insDetailRelationshipHeading')}</h2>
      <p style={editIntroStyle}>{t('insDetailRelationshipNote')}</p>

      {/*
        `rfqContactPhone` IS DELIBERATELY NOT HERE, and the reason is that it has no label.
        Measured: `/insurers/new` does not collect it (0 occurrences) and the detail view above does
        not render it, so no string names that field in either language. The api accepts it; the
        product has never had a word for it.

        Borrowing `insDetailPhoneLabel` is what the first version did, and a Playwright strict-mode
        violation killed it — `getByLabel('Company phone')` matched two inputs, which is the real
        defect rather than a test problem: two different fields wearing one visible label leaves the
        reader unable to tell which phone number they are editing. Inventing a word is forbidden, so
        the field is omitted and recorded. It needs one word from the owner.
      */}
      {textField('rfqContactName', 'insDetailRfqContactLabel')}
      {textField('rfqContactEmail', 'insNewRfqEmailLabel', 'email')}
      {textField('claimsContactName', 'insDetailClaimsContactLabel')}
      {textField('claimsContactEmail', 'insNewClaimsEmailLabel', 'email')}
      {textField('underwriterContact', 'insDetailUnderwriterLabel')}
      {textField('brokerRelationsName', 'insBrokerRelationsNameLabel')}
      {textField('brokerRelationsEmail', 'insBrokerRelationsEmailLabel', 'email')}
      {textField('brokerRelationsPhone', 'insBrokerRelationsPhoneLabel', 'tel')}
      {textField('creditTermsDays', 'insDetailCreditTermsLabel', 'number')}

      {/*
        MUTUALLY REQUIRED, which is what makes the database CHECK unreachable from here. A native
        `required` also FOCUSES the offending control when the submit is blocked, so the refusal is
        pointed at the field rather than reported as a sentence somewhere else on the page.
      */}
      {/*
        🔴 MESSAGE 74 ROW 7i — WHOSE SCALE, THEN WHICH GRADE ON IT.

        `Insurer.ratingAgencyId` has existed since module 0-ب item (e) and `UpdateInsurerDto`
        accepts it — and NO SCREEN rendered a control for it, measured 2026-12-16. So every
        rating in the product was a bare symbol with nothing saying whose scale it is, and an
        «A» from AM Best is not an «A» from S&P: AM Best's A is its third grade, S&P's is its
        sixth. A grade without its agency is not a weaker fact, it is a different one.

        ⚠️ AND THE GRADE PICKER IS EMPTY UNTIL AN AGENCY IS CHOSEN, which is the whole point —
        offering all 79 grades at once would let a reader file an S&P symbol under AM Best, which
        is the defect wearing a picker.
      */}
      {scales !== null && scales.length > 0 ? (
        <>
          <span id="insurer-rating-agency-label" style={insurerFieldLabelStyle}>
            {t('insDetailRatingAgencyLabel')}
          </span>
          <PickList
            label={t('insDetailRatingAgencyLabel')}
            searchLabel={t('commonSearch')}
            noMatchesLabel={t('commonNoMatches')}
            options={offeredRows(
              scales,
              (a) => a.id === original.ratingAgencyId,
            ).map((a) => ({
              value: a.id,
              label: language === 'AR' ? a.nameAr : a.nameEn,
            }))}
            selected={draft.ratingAgencyId ? [draft.ratingAgencyId] : []}
            onChange={(next) => {
              const agencyId = next[0] ?? '';
              set('ratingAgencyId')(agencyId);
              /*
                ⛔ CHANGING THE AGENCY CLEARS THE GRADE. A symbol kept across a change of agency
                is a grade on a scale that does not contain it — «Aaa» under Fitch — and it would
                survive the save, because the api stores the symbol as a string.
              */
              if (
                draft.financialStrengthRating &&
                !scales
                  .find((a) => a.id === agencyId)
                  ?.grades.some(
                    (g) => g.symbol === draft.financialStrengthRating,
                  )
              ) {
                set('financialStrengthRating')('');
              }
            }}
            testId="insurer-rating-agency"
          />
          <span id="insurer-rating-label" style={insurerFieldLabelStyle}>
            {t('insDetailRatingLabel')}
          </span>
          <PickList
            label={t('insDetailRatingLabel')}
            searchLabel={t('commonSearch')}
            noMatchesLabel={t('commonNoMatches')}
            options={offeredRows(
              scales.find((a) => a.id === draft.ratingAgencyId)?.grades ?? [],
              (g) =>
                draft.ratingAgencyId === original.ratingAgencyId &&
                g.symbol === original.financialStrengthRating,
            ).map((g) => ({
              value: g.symbol,
              /*
                🔴 WRAPPED IN A DIRECTIONAL ISOLATE, which the SCREENSHOT is what caught:
                on this Arabic screen «A++» rendered as «++A» and «A-» as «-A». The bidi algorithm
                gives a trailing `+`/`-` the paragraph's RTL direction, so the modifier jumps to
                the other side of the letter — and a rating symbol's whole value is that it is
                quoted exactly as the agency publishes it. «A-» and «-A» are not the same string
                to a reader comparing it with a certificate.

                ⚠️ U+2066 LRI … U+2069 PDI rather than a `<bdi>` element: `PickList`'s option
                label is a STRING, and the isolate is the string-level form of what `<bdi>` does.
                ⛔ Not `dir="ltr"` on the row, which would also flip the Arabic agency name.
              */
              label: `⁦${g.symbol}⁩`,
            }))}
            selected={
              draft.financialStrengthRating
                ? [draft.financialStrengthRating]
                : []
            }
            onChange={(next) => set('financialStrengthRating')(next[0] ?? '')}
            testId="insurer-rating"
            invalid={rescaleNeeded}
            describedBy={rescaleNeeded ? 'insurer-rating-rescale' : undefined}
          />
          {rescaleNeeded ? (
            <FieldError id="insurer-rating-rescale">
              {t('insRatingRechooseOnScaleChange')}
            </FieldError>
          ) : null}
        </>
      ) : (
        <Field
          label={t('insDetailRatingLabel')}
          name="financialStrengthRating"
          required={asOfTyped}
        >
          {(props) => (
            <TextInput
              {...props}
              name="financialStrengthRating"
              required={asOfTyped}
              data-insurer-rating-input=""
              value={draft.financialStrengthRating}
              onChange={(e) => set('financialStrengthRating')(e.target.value)}
            />
          )}
        </Field>
      )}
      <Field
        label={t('insNewRatingAsOfLabel')}
        name="financialStrengthRatingAsOf"
        required={ratingTyped}
      >
        {(props) => (
          <DateInput
            {...props}
            name="financialStrengthRatingAsOf"
            required={ratingTyped}
            data-insurer-rating-as-of-input=""
            value={draft.financialStrengthRatingAsOf}
            onChange={(e) => set('financialStrengthRatingAsOf')(e.target.value)}
          />
        )}
      </Field>

      {error !== null ? (
        <p role="alert" data-insurer-edit-error="">
          {error}
        </p>
      ) : null}

      <div style={editActionsStyle}>
        <Button
          type="submit"
          variant="primary"
          disabled={saving || nothingChanged || rescaleNeeded}
          data-insurer-edit-save=""
        >
          {saving ? t('insNewSavingButton') : t('commonSave')}
        </Button>
        <Button type="button" onClick={onCancel} disabled={saving}>
          {t('commonCancel')}
        </Button>
      </div>
    </Form>
  );
}
