'use client';

import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import {
  useNewestAnswer,
  useSearchAsTyped,
} from '../../../lib/navigation/search-as-typed';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  createVendor,
  listVendors,
  updateVendor,
  VENDOR_TYPES,
  type Vendor,
  type VendorType,
} from '../../../lib/supporting-operations/vendor-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Badge,
  Button,
  Field,
  Form,
  FormGrid,
  KeyValue,
  Note,
  PIPELINE_ALL_OPEN,
  Select,
  TextInput,
} from '../../../components/ui';
import { filterActionStyle } from '../../../components/ui/design-system.styles';
import { RegisterFile } from '../../../components/pdpl/RegisterFile';
import { ListPage } from '../../../components/templates';
import { AgreementCoverageCard } from '../../../components/vendor/AgreementCoverageCard';
import {
  getAgreementCoverage,
  type AgreementCoverage,
} from '../../../lib/supporting-operations/vendor-relationship-api';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';
import {
  vendorRiskTierWord,
  vendorTypeWord,
} from '../../../lib/supporting-operations/vendor-words';

/*
 * «الموردون» ON THE LIST TEMPLATE — owner decision 195 rulings 1, 2 and 6.
 *
 * ## HER WALK ON THIS SCREEN, WHICH IS THE HARSHEST LINE IN IT
 *
 *     *«شاشة الموردون مصيبة كبرى التصميم تاعها بخز و ما بتسجل غير الاسم و نوع المورد و لما تضغط ع
 *     زر ادارة في الجدول بيطلعلك التسجيل ناقص و تحت في أقسام و انا مش عارفة اني لازم اعبيها
 *     التصميم عشوائي بشكل رهيب و أبدا مش متناسق ولا سهل الاستعمال.»*
 *
 * Four complaints, and three of them are this file's:
 *
 *   1. The layout — a bare search form, then a create form, then the table. `check:form-first-
 *      viewport` names this screen. ⟶ `ListPage`: the list first, the create form in a side panel
 *      behind a named button, the filter on ONE grid line.
 *   2. «ما بتسجل غير الاسم و نوع المورد» — the create form really does take two fields, because
 *      everything else about a vendor is set on its own record. ⟶ The panel says so, and the row's
 *      own panel carries the facts with the link to the rest, so «ادارة» is no longer the only way
 *      to learn what a vendor has.
 *   3. Two RAW renders in the table, which is why it read as unfinished:
 *        · `{vendor.vendorType}` — the stored enum at an Arabic reader, while this screen's own
 *          `<select>` translated the identical values through `ENUM_LABEL.VendorType`.
 *        · `{vendor.riskTier ?? 'unassigned'}` — **hardcoded English**, which
 *          `check:hardcoded-english` already reported (class 17, «lowercase-rendered»), beside a
 *          tier that was also raw. ⟶ Both worded now, and ⛔ NO new Arabic: `ENUM_LABEL.RiskTier`
 *          and `vendUnassigned` both ship, and the vendor DETAIL screen already uses the second
 *          for this exact cell.
 *
 * ⚠️ The fourth complaint — «زر ادارة … بيطلعلك التسجيل ناقص» — is `/vendors/[id]`'s, which is a
 * `RecordPage` conversion rather than this file's. Not silently half-done: see the report.
 */

const relationOf = (vendor: Vendor): 'OPEN' | 'ENDED' =>
  vendor.terminationDataReturnConfirmedAt ? 'ENDED' : 'OPEN';

/** The create panel's own key, so the one panel slot can hold either shape. */
const NEW = 'new';

export default function VendorsPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [vendors, setVendors] = useState<Vendor[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [vendorType, setVendorType] = useState<VendorType>('other');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  // Part F item #6 — bilingual full-text search over name. Submit-triggered,
  // matching customers/page.tsx's and prospects/page.tsx's own.
  const [search, setSearch] = useKeptOnReturn('/vendors', 'search', '');
  const [searchTerm, setSearchTerm] = useKeptOnReturn('/vendors', 'searchTerm', '');
  useSearchAsTyped(search, searchTerm, setSearchTerm);
  const ask = useNewestAnswer();

  /*
   * The SERVER half of a field refusal — decisions 172 and 176. This screen used
   * `actionErrorText` for its create, which `action-error.ts`'s own header calls the wrong tool for
   * a form: it returns ONE line for the whole act, so a nameable bad field reads «حدث خطأ ما».
   */
  const labels = useMemo(
    () => ({ name: t('venColName'), vendorType: t('venColType') }),
    [t],
  );
  const refusal = useFieldErrors(labels);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const [coverage, setCoverage] = useState<AgreementCoverage | null>(null);
  const [onlyWithout, setOnlyWithout] = useState(false);
  const [relation, setRelation] = useState<'ALL' | 'OPEN' | 'ENDED'>('ALL');

  const load = useCallback(
    async (term: string) => {
      const mine = ask();
      try {
        const result = await listVendors(undefined, term || undefined);
        if (!mine()) return;
        setVendors(result);
        setLoadError(null);
      } catch (err) {
        if (!mine()) return;
        setVendors(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'venRefusalAct', 'vendor.read')
            : actionErrorText(err, t, 'venLoadError'),
        );
      }
    },
    [t, ask],
  );

  useEffect(() => {
    if (!user) return;
    // The async IIFE, not a bare `void load()` — `react-hooks/set-state-in-effect` refuses that.
    void (async () => {
      await load(searchTerm);
    })();
  }, [user, searchTerm, load]);

  // A figure above the list: when it cannot be read, the list still opens.
  useEffect(() => {
    if (!user) return;
    void getAgreementCoverage()
      .then(setCoverage)
      .catch(() => setCoverage(null));
  }, [user]);

  async function onCreate(e: FormEvent): Promise<void> {
    e.preventDefault();
    refusal.clear();
    try {
      await createVendor({ name, vendorType });
      setName('');
      setPanel(null);
      await load(searchTerm);
    } catch (err) {
      refusal.capture(err, 'venCreateError');
    }
  }

  async function saveEdit(id: string): Promise<void> {
    refusal.clear();
    try {
      await updateVendor(id, { name: editingName });
      setEditingId(null);
      await load(searchTerm);
    } catch (err) {
      refusal.capture(err, 'venUpdateError');
    }
  }

  if (isLoading || !user) return null;

  /*
   * ONE HOME FOR BOTH WORDS — `lib/supporting-operations/vendor-words.ts`. `/vendors/[id]` had the
   * identical pair of raw renders, so fixing them per screen would have been two copies of one
   * rule, free to disagree the day a vendor type is added.
   */
  const typeWord = (value: string): string => vendorTypeWord(value, language);
  const tierWord = (value: string | null): string =>
    vendorRiskTierWord(value, language, t('vendUnassigned'));

  const rows =
    vendors === null
      ? null
      : vendors
          .filter((v) => !onlyWithout || coverage?.vendorIds.includes(v.id))
          .filter((v) => relation === 'ALL' || relation === relationOf(v))
          .map((vendor) => ({
          id: vendor.id,
          name: vendor.name,
          cells: [
            typeWord(vendor.vendorType),
            <Badge key="tier" tone={vendor.riskTier === null ? 'neutral' : 'info'}>
              {tierWord(vendor.riskTier)}
            </Badge>,
            t(relationOf(vendor) === 'ENDED' ? 'c1vRelationEnded' : 'c1vRelationOpen'),
          ],
          /*
           * 🔴 THE STAGE BADGE IS GONE — OWNER DECISION 199 RULING 2, ITEM 14: «the «النوع» column
           * appears twice and the second prints the word «النوع» on every row».
           *
           * It did exactly that: `t('venColType')` is the COLUMN HEADING, «النوع», rendered into
           * every row's stage badge — so a register of twelve vendors carried the word «النوع»
           * twelve times beside a column already headed with it, and the badge said nothing about
           * the vendor it was on. The comment that stood here was right that a vendor register has
           * no workflow, and the conclusion it drew was to print a constant.
           *
           * ⟶ A register with no workflow reports no stage. `Pipeline` draws none for a row
           * without one, and the TYPE is already the first column — where it is a fact about the
           * vendor rather than a repetition of the heading above it.
           */
          onOpen: () => {
            setEditingId(vendor.id);
            setEditingName(vendor.name);
            setPanel(vendor.id);
          },
          action: (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => router.push(`/vendors/${vendor.id}`)}
            >
              {t('venManageButton')}
            </Button>
          ),
        }));

  const editing = vendors?.find((v) => v.id === editingId) ?? null;
  const showingRow = panel !== null && panel !== NEW && editing !== null;

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('venHeading')}
        description={t('venIntro')}
        above={
          coverage && coverage.mediumAndHigh > 0 ? (
            <AgreementCoverageCard
              coverage={coverage}
              showingThem={onlyWithout}
              onShow={setOnlyWithout}
            />
          ) : null
        }
        createAction={
          /* 195/2 — the button names what it creates. «تسجيل مورّد جديد», already shipped. */
          <Button
            variant="primary"
            onClick={() => setPanel(NEW)}
            data-new-vendor=""
          >
            {t('venCreateHeading')}
          </Button>
        }
        list={{
          /* ⛔ No stage strip: a vendor register is not a path. `Pipeline` draws none for `[]`. */
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          columns: [
            t('venColType'),
            t('venColRiskTier'),
            t('c1vRelationCol'),
          ],
          rows,
          loadError,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          /*
           * ONE filter on ONE grid line — `FilterBar`'s own grid, which is what her «قريد» is.
           * ⛔ Not the bare `<form>` with a label, an input and a button strung along a line,
           * which is what this screen had.
           */
          filters: (
            <>
              <RegisterFile name="vendors" />
              <Field label={t('c1vRelationCol')} name="relation">
                {(p) => (
                  <Select
                    {...p}
                    data-testid="vendor-relation"
                    value={relation}
                    onChange={(e) => setRelation(e.target.value as typeof relation)}
                  >
                    <option value="ALL">{t('c1vRelationAll')}</option>
                    <option value="OPEN">{t('c1vRelationOpen')}</option>
                    <option value="ENDED">{t('c1vRelationEnded')}</option>
                  </Select>
                )}
              </Field>
              <Field label={t('commonSearch')} name="search">
                {(p) => (
                  <TextInput
                    {...p}
                    name="search"
                    dir="auto"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setSearchTerm(search);
                    }}
                    placeholder={t('venSearchPlaceholder')}
                  />
                )}
              </Field>
              {/*
                ⚠️ THE BUTTON STAYS, AND ITS OWN SPEC IS WHY. My first conversion dropped it and
                searched on Enter alone — which is a behaviour change nobody asked for, and
                `vendors.spec.ts` failed on the missing control rather than on the layout. A
                reader who has learned to press «بحث» should not have to discover that the key
                does something instead. ⟶ It is a grid CELL on the same line now, which is what
                the owner's «قريد» asks for; the old shape was a label, an input and a button
                strung along a bare `<form>`.
              */}
              {/*
                ⚠️ AND IT DOES NOT FILL ITS TRACK — owner decision 199 ruling 2, item 14: «the
                search button is half the screen wide». `FilterBar` is a GRID, so a child stretches
                to its column unless told otherwise, and a button stretched across a 500px track
                reads as the screen's primary action rather than as the search's own control.
                `justify-self: start` is the grid answer; ⛔ a width would be a second decision
                about a control the design system already sizes.
              */}
              <div style={filterActionStyle}>
                <Button onClick={() => setSearchTerm(search)}>
                  {t('commonSearch')}
                </Button>
              </div>
            </>
          ),
          labels: {
            name: t('venColName'),
            /*
             * 🔴 NO `stage` AND NO `daysInStage` — AND THE HALF-FIX IS THE FINDING.
             *
             * Item 14 took the stage BADGE off this row (it drew the word «النوع» on every line
             * beside the column that already holds the type), and left the LABEL. `Pipeline`
             * draws its stage COLUMN from the label, so the register kept two columns both headed
             * «النوع» — a defect removed from the rows and left standing in the header.
             *
             * ⚠️ Found by looking at item 18's screenshot of this screen, not by a test: the
             * heading is a real dictionary key in a real column, and nothing on this screen reads
             * the stage column at all.
             *
             * ⟶ Omitting the pair is the mechanism — `Pipeline` switches the whole stage column
             * off when its LABEL is absent, which is the call `/prospects` records and the one
             * `/information-assets` took earlier in this message.
             */
            action: t('commonActions'),
            /*
             * 🔴 NO `orderLegend` — IT WAS THIS SCREEN'S OWN INTRO, PRINTED A SECOND TIME.
             *
             * `description={t('venIntro')}` renders it under the title and this slot rendered the
             * IDENTICAL sentence again below the table: two copies in one viewport, which is
             * decision 153 ruling 1. Found by looking at item 18's screenshot of this screen, and
             * swept rather than fixed once — `/information-assets` had it too, and `/claims` and
             * `/leads` are correct because their legends really are about ORDER.
             *
             * ⚠️ And it was never an order legend. Every shipped one says «الأقدم في مرحلته
             * أولاً» — a sentence about a STAGE — so a stage-less register given one makes a
             * false claim about its own order on top of the duplication.
             */
            empty:
              searchTerm || relation !== 'ALL' ? t('venNoneMatch') : t('venNone'),
            stripLabel: t('venHeading'),
            terminalStripLabel: t('venHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('venLoading'),
          },
          panel: {
            open: panel !== null,
            heading: showingRow ? editing.name : t('venCreateHeading'),
            closeLabel: t('commonClose'),
            onClose: () => {
              setPanel(null);
              setEditingId(null);
            },
            children: showingRow ? (
              <Form
                labels={labels}
                serverError={refusal.fieldError}
                onValidSubmit={() => void saveEdit(editing.id)}
                data-rename-vendor=""
              >
                {refusal.banner ? <Note tone="warning">{refusal.banner}</Note> : null}
                <FormGrid>
                  <Field label={t('venColName')} name="name" required>
                    {(p) => (
                      <TextInput
                        {...p}
                        name="name"
                        dir="auto"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        required
                      />
                    )}
                  </Field>
                </FormGrid>
                {/*
                  The facts the row carries, read-only — her «التسجيل ناقص» complaint is that the
                  only way to learn anything about a vendor was to press «ادارة» and meet a long
                  form. The panel answers it in place, and the manage button is still there for
                  the rest.
                */}
                <KeyValue
                  rows={[
                    { term: t('venColType'), value: typeWord(editing.vendorType) },
                    { term: t('venColRiskTier'), value: tierWord(editing.riskTier) },
                  ]}
                />
                <Button type="submit" variant="primary">
                  {t('commonSave')}
                </Button>
              </Form>
            ) : (
              <Form
                labels={labels}
                serverError={refusal.fieldError}
                onValidSubmit={(e) => void onCreate(e)}
                data-create-vendor=""
              >
                {refusal.banner ? <Note tone="warning">{refusal.banner}</Note> : null}
                <FormGrid>
                  <Field label={t('venColName')} name="name" required>
                    {(p) => (
                      <TextInput
                        {...p}
                        name="name"
                        dir="auto"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                      />
                    )}
                  </Field>
                  <Field label={t('venColType')} name="vendorType">
                    {(p) => (
                      <Select
                        {...p}
                        name="vendorType"
                        value={vendorType}
                        onChange={(e) => setVendorType(e.target.value as VendorType)}
                      >
                        {VENDOR_TYPES.map((opt) => (
                          <option key={opt} value={opt}>
                            {t(ENUM_LABEL.VendorType[opt])}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </FormGrid>
                <Button type="submit" variant="primary">
                  {t('venSubmitButton')}
                </Button>
              </Form>
            ),
          },
          testId: 'vendors',
        }}
      />
    </main>
  );
}
