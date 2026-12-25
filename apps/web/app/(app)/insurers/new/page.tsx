'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { errorStyle } from '../../../../components/auth/auth-form.styles';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { getInsurerDirectoryEntry } from '../../../../lib/insurer/insurer-directory-api';
import {
  registerInsurer,
  STRUCTURE_LABEL_KEY,
  type InsurerStructure,
  type RegisterInsurerInput,
} from '../../../../lib/insurer/insurer-api';
import {
  listInsurerMasters,
  type InsurerMaster,
} from '../../../../lib/insurer/insurer-master-api';
import {
  listInsuranceLines,
  type InsuranceLine,
} from '../../../../lib/insurer/insurance-line-api';
import {
  DateInput,
  ErrorState,
  Form,
  PageHeader,
} from '../../../../components/ui';
import {
  fieldStyle,
  formRowStyle,
  fullWidthControlStyle,
  pageStackStyle,
  sectionStyle,
  stackedFieldStyle,
} from '../../../../components/lead/lead.styles';
import { hasPermission } from '../../../../lib/auth/permissions';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { legalDisplayName } from '../../../../lib/i18n/names';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../../lib/i18n/action-error';

const STRUCTURES: readonly InsurerStructure[] = [
  'CONVENTIONAL',
  'TAKAFUL',
  'TAKAFUL_WINDOW',
];

/**
 * Registering an insurer, by either identity path.
 *
 * ## The two paths are a RADIO, not two forms and not two optional fields
 *
 * The API accepts exactly one of `insurerMasterId` or (`legalName` + `legalNameAr`), and refuses
 * both-or-neither with a 422 naming which. A form with both sets of fields always visible would let
 * someone fill in both and only find out on submit. A radio makes the invalid combination
 * unexpressible, which is the same reason `RegisterInsurerInput` is a union type rather than a bag
 * of optional fields.
 *
 * ## Why the catalogue path can be unavailable
 *
 * The picker needs `insurer.master.read`. A user who holds `insurer.create` without it
 * can still register locally — which is the path that needs no catalogue — so a 403 on the
 * catalogue disables that half and says so, rather than failing the whole screen.
 */
export default function RegisterInsurerPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const canRegister = !!user && hasPermission(user, 'insurer.create');

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * MESSAGE 74 ROW 5 — ARRIVING FROM A DIRECTORY CARD, WITH THE COMPANY ALREADY NAMED.
   *
   * The directory's detail panel sends `?legalName=` + `?legalNameAr=`, which is exactly the PAIR
   * this route's api accepts as the alternative to an `insurerMasterId`. ⛔ The directory's own
   * `directoryKey` is NOT sent and could not be: its type says it «is not an `Insurer.id` and
   * cannot be used to fetch one».
   *
   * ⟶ And arriving with a name means the LOCAL path, not the catalogue one: the reader has already
   *   chosen a specific company by name, so landing them on the master picker would make them
   *   choose it again from a list that may not contain it.
   *
   * ⚠️ READ ONCE, AS THE INITIAL VALUE — `/customers/[id]`'s `?pane=` precedent. ⛔ Not a controlled
   * URL: it would put a history entry behind every keystroke in the name field.
   */
  const searchParams = useSearchParams();
  const arrivingName = searchParams.get('legalName') ?? '';
  const arrivingNameAr = searchParams.get('legalNameAr') ?? '';
  const arrivedNamed = arrivingName !== '' || arrivingNameAr !== '';
  /*
   * 🔴 WALK FINDINGS A4 · A12 — THE DIRECTORY'S OWN KEY, WHICH THE COMMENT ABOVE SAID COULD
   * NOT TRAVEL.
   *
   * It said `directoryKey` «is not an `Insurer.id` and cannot be used to fetch one». True, and
   * the conclusion does not follow — walk finding S3's shape. The key is an `InsurerMaster.id` or
   * a canonical name key, and `GET /insurer-directory/:directoryKey` resolves it under
   * `insurer.directory.read`, which this reader already holds to have seen the entry at all.
   *
   * ⟶ With it, nothing on this form is retyped, and a company the shared catalogue knows is
   *   LINKED rather than copied.
   */
  const arrivingDirectoryKey = searchParams.get('directoryKey') ?? '';

  const [path, setPath] = useState<'MASTER' | 'LOCAL'>(
    arrivedNamed ? 'LOCAL' : 'MASTER',
  );
  const [masters, setMasters] = useState<InsurerMaster[] | null>(null);
  /**
   * 🔴 THE ONE COMPANY THIS PRESS IS ABOUT — WALK 2 ROW 50.
   *
   * Set when the reader arrived from the directory and the entry is in the shared catalogue, so
   * the catalogue picker always has the company they chose in it — even for a reader who cannot
   * list the whole catalogue. ⛔ Not a cache of the catalogue: exactly one entry, the one in the
   * URL.
   */
  const [arrivingMaster, setArrivingMaster] = useState<{
    id: string;
    name: string | null;
    nameAr: string | null;
  } | null>(null);
  const [lines, setLines] = useState<InsuranceLine[]>([]);

  const [insurerMasterId, setInsurerMasterId] = useState('');
  const [legalName, setLegalName] = useState(arrivingName);
  const [legalNameAr, setLegalNameAr] = useState(arrivingNameAr);
  const [structure, setStructure] = useState('');
  const [companyPhone, setCompanyPhone] = useState('');
  const [companyEmail, setCompanyEmail] = useState('');
  const [companyWebsite, setCompanyWebsite] = useState('');
  const [companyCorrespondenceAddress, setCompanyCorrespondenceAddress] = useState('');
  const [lineIds, setLineIds] = useState<string[]>([]);
  const [creditTermsDays, setCreditTermsDays] = useState('');

  const [rfqContactName, setRfqContactName] = useState('');
  const [rfqContactEmail, setRfqContactEmail] = useState('');
  const [claimsContactName, setClaimsContactName] = useState('');
  const [claimsContactEmail, setClaimsContactEmail] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [ms, ls] = await Promise.all([
      // `null` distinguishes "not allowed to see the catalogue" from "the catalogue is empty" —
      // the first disables the path and explains why, the second is just a short list.
      listInsurerMasters().catch(() => null),
      listInsuranceLines().catch(() => [] as InsuranceLine[]),
    ]);
    setMasters(ms);
    setLines(ls);
    if (ms === null) setPath('LOCAL');

    /*
     * 🔴 THE COMPANY'S OWN RECORD, FETCHED RATHER THAN RETYPED — walk findings A4 and A12.
     *
     * ⚠️ IT DOES NOT OVERWRITE WHAT THE READER HAS TYPED. The fields are seeded only where they
     * are still empty, because this effect can land after a reader has started filling the form
     * — clobbering their typing to «help» is the defect this would otherwise introduce.
     *
     * ⚠️ AND A FAILURE IS SILENT HERE, DELIBERATELY. The entry can vanish between the press and
     * the fetch (two offices' records merging), and the form already carries the company's NAME
     * from the same press — so the honest outcome is a form that is named but not pre-filled,
     * never an empty form and a refusal about a key the reader never saw.
     */
    if (!arrivingDirectoryKey) return;
    const entry = await getInsurerDirectoryEntry(arrivingDirectoryKey).catch(
      () => null,
    );
    if (!entry) return;
    /*
     * 🔴 THE LINES THE COMPANY WRITES COME OVER TOO — «nothing retyped» includes these.
     *
     * ⚠️ MATCHED ON THE PLATFORM `code`, which is the only identity the two lists share: the
     * directory's entry carries a line's CODE and name, and this form picks from
     * `InsuranceLine` rows by id. ⛔ A name match would be a shape match standing in for an
     * identity — two offices can write the same line under different words, which is exactly
     * what the shared code exists to prevent.
     *
     * ⚠️ A LINE WITH NO CODE IS SKIPPED, not guessed at: `code` is nullable on both sides, and
     * an office's own line is deliberately not resolvable from the shared catalogue.
     */
    const byCode = new Map(
      ls.filter((l) => l.code).map((l) => [l.code as string, l.id]),
    );
    const matched = entry.lines
      .map((l) => (l.code ? byCode.get(l.code) : undefined))
      .filter((id): id is string => id !== undefined);
    if (matched.length > 0) setLineIds((v) => (v.length > 0 ? v : matched));

    if (entry.catalogued) {
      /* The catalogue owns this company's identity, so the link IS the registration path. */
      setPath('MASTER');
      setInsurerMasterId(arrivingDirectoryKey);
      /*
       * 🔴 WALK 2 ROW 50's SECOND HALF — AND THIS IS WHAT MADE IT A DEAD END.
       *
       * These two lines switch the form to the catalogue path, and the picker on that path is fed
       * from `masters` — which is `null` for a reader who cannot LIST the catalogue. So the branch
       * above had already set `path` to `'LOCAL'` and printed «الدليل العام غير متاح لك», and then
       * this flipped it back to a `required` `<select>` with no options in it. The id WAS set; it
       * simply matched nothing, so the box rendered empty and the save was refused for it.
       *
       * ⟶ `GET /insurer-masters` is widened (the screen's own `insurer.create` joins its any-of),
       *   so the list arrives for exactly this reader. ⚠️ AND THE ARRIVING COMPANY IS OFFERED
       *   ANYWAY: the entry is resolved and named by the time this runs, so a reader who can read
       *   the DIRECTORY and still not the catalogue gets the one company they chose rather than
       *   an empty mandatory box. ⛔ That is not a second copy of the catalogue — it is the one
       *   entry this press is about.
       */
      setArrivingMaster({
        id: arrivingDirectoryKey,
        name: entry.name,
        nameAr: entry.nameAr,
      });
    }
    setStructure((v) => v || (entry.structure ?? ''));
    setCompanyPhone((v) => v || (entry.companyPhone ?? ''));
    setCompanyEmail((v) => v || (entry.companyEmail ?? ''));
    setCompanyWebsite((v) => v || (entry.companyWebsite ?? ''));
    setCompanyCorrespondenceAddress(
      (v) => v || (entry.companyCorrespondenceAddress ?? ''),
    );
    setLegalName((v) => v || (entry.name ?? ''));
    setLegalNameAr((v) => v || (entry.nameAr ?? ''));
  }, [arrivingDirectoryKey]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    try {
      // Built as the union's two shapes, so the "both paths" combination the API refuses cannot be
      // constructed here at all.
      const identity: Pick<
        RegisterInsurerInput,
        'insurerMasterId' | 'legalName' | 'legalNameAr'
      > =
        path === 'MASTER'
          ? { insurerMasterId: insurerMasterId.trim() }
          : { legalName: legalName.trim(), legalNameAr: legalNameAr.trim() };

      const created = await registerInsurer({
        ...identity,
        structure: structure as InsurerStructure,
        companyPhone: companyPhone.trim(),
        companyEmail: companyEmail.trim(),
        ...(companyWebsite.trim() ? { companyWebsite: companyWebsite.trim() } : {}),
        ...(companyCorrespondenceAddress.trim()
          ? { companyCorrespondenceAddress: companyCorrespondenceAddress.trim() }
          : {}),
        ...(lineIds.length ? { lineIds } : {}),
        ...(creditTermsDays.trim()
          ? { creditTermsDays: Number(creditTermsDays.trim()) }
          : {}),
        /* ⛔ NO RATING FIELDS: the pair is set on the record, where both halves of its rule
           live together. See the panel above the company section. */
        ...(rfqContactName.trim() ? { rfqContactName: rfqContactName.trim() } : {}),
        ...(rfqContactEmail.trim() ? { rfqContactEmail: rfqContactEmail.trim() } : {}),
        ...(claimsContactName.trim()
          ? { claimsContactName: claimsContactName.trim() }
          : {}),
        ...(claimsContactEmail.trim()
          ? { claimsContactEmail: claimsContactEmail.trim() }
          : {}),
      } as RegisterInsurerInput);
      router.push(`/insurers/${created.id}`);
    } catch (err) {
      // The API's own message is shown verbatim for a 409 and a 422: it names WHICH uniqueness was
      // refused ("already registered from the catalogue" vs "already registered locally under a
      // name that matches"), and a generic "could not save" would throw away the only sentence
      // that tells the administrator what to do next.
      setFormError(actionErrorText(err, t, 'insNewError'));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;
  if (!canRegister)
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('insNewHeading')} />
        <p role="alert" style={errorStyle}>
          {permissionRefusal(t, 'insNewRefusalAct', 'insurer.create')}
        </p>
      </main>
    );

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('insNewHeading')}
        description={t('insNewIntro')}
      />

      {/*
        ⚠️ THE LABELS MAP NAMES EVERY REQUIRED CONTROL ON THIS FORM, and each control carries the
        matching `name`: that is what `Form` keys «{الخانة} مطلوبة.» on. ⛔ A field missing from
        here is not a crash — it falls back to the generic Arabic refusal — but the reader is then
        told «something is wrong» instead of WHICH box, which is decision 172 question أ.1's own
        answer أ.
      */}
      <Form
        labels={{
          insurerMasterId: t('insNewMasterLabel'),
          legalName: t('insNewLegalNameLabel'),
          legalNameAr: t('insNewLegalNameArLabel'),
          structure: t('insNewStructureLabel'),
          companyPhone: t('insNewPhoneLabel'),
          companyEmail: t('insNewEmailLabel'),
        }}
        onValidSubmit={submit}
      >
        <fieldset style={sectionStyle}>
          <legend>{t('insNewPathLabel')}</legend>
          <label style={{ marginInlineEnd: '1rem' }}>
            <input
              type="radio"
              name="identityPath"
              value="MASTER"
              checked={path === 'MASTER'}
              disabled={masters === null}
              onChange={() => setPath('MASTER')}
            />{' '}
            {t('insNewPathMaster')}
          </label>
          <label>
            <input
              type="radio"
              name="identityPath"
              value="LOCAL"
              checked={path === 'LOCAL'}
              onChange={() => setPath('LOCAL')}
            />{' '}
            {t('insNewPathLocal')}
          </label>
          {/*
            🔴 WALK 2 ROW 50 — THE NOTE STOOD BESIDE A FORM DOING THE OPPOSITE OF WHAT IT SAID.
            «الدليل العام غير متاح لك، لذا يبقى التسجيل المحلي هو المسار المتوفر» was printed while
            the form had just switched ITSELF to the catalogue path for an arriving company. ⟶ It
            is true only when there is no arriving company to offer.
          */}
          {masters === null && arrivingMaster === null ? (
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
              {t('insNewMasterUnavailable')}
            </p>
          ) : null}

          {path === 'MASTER' ? (
            <label style={stackedFieldStyle}>
              {t('insNewMasterLabel')}
              <select
                aria-label={t('insNewMasterLabel')}
                name="insurerMasterId"
                value={insurerMasterId}
                onChange={(e) => setInsurerMasterId(e.target.value)}
                required
              >
                <option value="">{t('insNewMasterChoose')}</option>
                {/*
                  🔴 WALK 2 ROW 50 — the arriving company is an option even when the catalogue
                  list is not available to this reader. ⛔ And it is not DUPLICATED when the list
                  does arrive and already contains it.
                */}
                {arrivingMaster &&
                !(masters ?? []).some((m) => m.id === arrivingMaster.id) ? (
                  <option value={arrivingMaster.id}>
                    {language === 'AR'
                      ? (arrivingMaster.nameAr ?? arrivingMaster.name ?? '')
                      : (arrivingMaster.name ?? arrivingMaster.nameAr ?? '')}
                  </option>
                ) : null}
                {(masters ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {legalDisplayName(m, language)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div style={formRowStyle}>
              <label style={fieldStyle}>
                {t('insNewLegalNameLabel')}
                <input
                  aria-label={t('insNewLegalNameLabel')}
                name="legalName"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  required
                />
              </label>
              <label style={fieldStyle}>
                {t('insNewLegalNameArLabel')}
                <input
                  aria-label={t('insNewLegalNameArLabel')}
                name="legalNameAr"
                  value={legalNameAr}
                  onChange={(e) => setLegalNameAr(e.target.value)}
                  required
                />
              </label>
            </div>
          )}
        </fieldset>

        <fieldset style={sectionStyle}>
          <legend>{t('insNewCompanyHeading')}</legend>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
            {t('insNewCompanyIntro')}
          </p>
          <div style={formRowStyle}>
            {/* ⚠️ `stackedFieldStyle` RATHER THAN `fieldStyle`: the latter is a flex BASIS only,
                with no stacking, so the `<select>` inside it sized to its own content and the
                eye-gate sweep measured it at 119px. A text box stretches on its own; a select
                does not. */}
            <label style={stackedFieldStyle}>
              {t('insNewStructureLabel')}
              <select
                aria-label={t('insNewStructureLabel')}
                name="structure"
                value={structure}
                onChange={(e) => setStructure(e.target.value)}
                required
              >
                <option value="">{t('insNewStructureChoose')}</option>
                {STRUCTURES.map((s) => (
                  <option key={s} value={s}>
                    {t(STRUCTURE_LABEL_KEY[s])}
                  </option>
                ))}
              </select>
            </label>
            <label style={fieldStyle}>
              {t('insNewPhoneLabel')}
              <input
                aria-label={t('insNewPhoneLabel')}
                name="companyPhone"
                value={companyPhone}
                onChange={(e) => setCompanyPhone(e.target.value)}
                required
              />
            </label>
            <label style={fieldStyle}>
              {t('insNewEmailLabel')}
              <input
                type="email"
                aria-label={t('insNewEmailLabel')}
                name="companyEmail"
                value={companyEmail}
                onChange={(e) => setCompanyEmail(e.target.value)}
                required
              />
            </label>
          </div>
          <div style={formRowStyle}>
            <label style={fieldStyle}>
              {t('insNewWebsiteLabel')}
              <input
                aria-label={t('insNewWebsiteLabel')}
                value={companyWebsite}
                onChange={(e) => setCompanyWebsite(e.target.value)}
              />
            </label>
            <label style={fieldStyle}>
              {t('insNewAddressLabel')}
              <input
                aria-label={t('insNewAddressLabel')}
                value={companyCorrespondenceAddress}
                onChange={(e) => setCompanyCorrespondenceAddress(e.target.value)}
              />
            </label>
          </div>
          <label style={stackedFieldStyle}>
            {t('insLinesLabel')}
            {/* Multi-select rather than a chip picker: the API takes ONE array of ids mixing
                catalogue lines and this office's own additions, because whether a line came from
                the standard 32 is our data model and not a distinction the person picking should
                have to make. */}
            <select
              multiple
              style={fullWidthControlStyle}
              aria-label={t('insLinesLabel')}
              data-lines-picker=""
              value={lineIds}
              onChange={(e) =>
                setLineIds(
                  Array.from(e.target.selectedOptions).map((o) => o.value),
                )
              }
              size={6}
            >
              {lines.map((l) => (
                <option key={l.id} value={l.id}>
                  {language === 'AR' ? l.nameAr : l.nameEn}
                  {l.isStandard ? '' : ` · ${t('insOfficeLineBadge')}`}
                </option>
              ))}
            </select>
            {/*
              🔴 THE EMPTY STATE THIS SCREEN NEVER HAD, AND REMOVING THE RATING PICKERS IS WHAT
              EXPOSED IT. `check:four-states` counted `/insurers/new` as having an empty-state
              signal because `PickList` passes `commonNoMatches` — so the pickers were standing in
              for a state this screen does not otherwise express, and the gate went from 0 to 1
              the moment they left. ⚠️ A multi-select with nothing in it is a six-row empty box
              and says nothing at all.
              ⛔ `iprogdNoLines` («لا توجد فروع تأمين.») is a shipped sentence and is USED rather
              than a second one written — decision 180 ruling 1's own instruction.
            */}
            {lines.length === 0 ? (
              <p role="status" data-lines-empty="">
                {t('iprogdNoLines')}
              </p>
            ) : null}
          </label>
        </fieldset>

        <fieldset style={sectionStyle}>
          <legend>{t('insNewRelationshipHeading')}</legend>
          <p style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
            {t('insNewRelationshipIntro')}
          </p>
          <div style={formRowStyle}>
            <label style={fieldStyle}>
              {t('insNewCreditTermsLabel')}
              <input
                aria-label={t('insNewCreditTermsLabel')}
                value={creditTermsDays}
                onChange={(e) => setCreditTermsDays(e.target.value)}
                inputMode="numeric"
              />
            </label>
            {/*
              🔴 THE RATING PAIR IS NOT ASKED FOR HERE, AND THE CAPTURE-DRIVEN ROUTE TO THAT
              DECISION IS WORTH THE PARAGRAPH.

              This screen held a FREE TEXT rating box while the record's own panel had message 74
              row 7i's pair — the AGENCY, then that agency's own scale — so an office could file
              «A» here with nothing saying whose «A» it is, and an «A» from AM Best is its THIRD
              grade where S&P's is its SIXTH. The first fix was to port both pickers here.

              ⚠️ AND PORTING THEM BROKE A RULE THAT NOTHING ELSE EXPRESSED, which `insurers.spec.ts`
              is what said so: `Insurer_rating_carries_its_date` demands BOTH columns or NEITHER,
              and this form expressed that with `required` on two text inputs, in both directions.
              A `PickList` has no `required` to mirror, so the «a date needs its grade» half would
              have been lost — a 422 the reader could not have avoided.

              ⟶ ONE HOME FOR THE PAIR, AND IT IS THE RECORD. `InsurerEditPanel` carries the agency
              picker, its scale, the bidirectional `required`, and the rule that changing the
              agency BLOCKS the save until a grade on the new scale is chosen. ⛔ Two screens
              cannot hold half a rule each.

              ⚠️ What it costs is one step: an office registers the company, then sets its rating
              on the record. What it buys is that no path in the product can store a grade with no
              agency, or a date with no grade.
            */}
            <label style={fieldStyle}>
              {t('insNewRfqContactLabel')}
              <input
                aria-label={t('insNewRfqContactLabel')}
                value={rfqContactName}
                onChange={(e) => setRfqContactName(e.target.value)}
              />
            </label>
            <label style={fieldStyle}>
              {t('insNewRfqEmailLabel')}
              <input
                type="email"
                aria-label={t('insNewRfqEmailLabel')}
                value={rfqContactEmail}
                onChange={(e) => setRfqContactEmail(e.target.value)}
              />
            </label>
          </div>
          <div style={formRowStyle}>
            <label style={fieldStyle}>
              {t('insNewClaimsContactLabel')}
              <input
                aria-label={t('insNewClaimsContactLabel')}
                value={claimsContactName}
                onChange={(e) => setClaimsContactName(e.target.value)}
              />
            </label>
            <label style={fieldStyle}>
              {t('insNewClaimsEmailLabel')}
              <input
                type="email"
                aria-label={t('insNewClaimsEmailLabel')}
                value={claimsContactEmail}
                onChange={(e) => setClaimsContactEmail(e.target.value)}
              />
            </label>
          </div>
        </fieldset>

        {formError ? (
          <ErrorState title={formError} />
        ) : null}

        <button type="submit" disabled={busy}>
          {busy ? t('insNewSavingButton') : t('insNewSubmitButton')}
        </button>
      </Form>
    </main>
  );
}
