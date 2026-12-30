'use client';

import { type CSSProperties, type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { OpenForUnsavedPaper } from '../../../components/paper/OfferedPapers';
import { useRouter } from 'next/navigation';

import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  BCP_DR_SCENARIOS,
  createBcpDrPlan,
  getBcpDrPlanCoverage,
  openBcpDrPlanDocument,
  recordBcpDrPlanTest,
  updateBcpDrPlan,
  type BcpDrPlan,
  type BcpDrScenario,
  type ScenarioCoverage,
} from '../../../lib/supporting-operations/bcp-dr-plan-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  Card,
  DateInput,
  EmptyState,
  ErrorState,
  Field,
  Form,
  FormGrid,
  Note,
  SidePanel,
  SkeletonList,
  Stepper,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
  type Step,
} from '../../../components/ui';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';
import { Select } from '../../../components/ui/Select';
import { PaperUpload } from '../../../components/paper/PaperUpload';
import { PaperOpen } from '../../../components/paper/PaperOpen';
import type { UploadedPaper } from '../../../lib/paper/paper-api';

/*
 * «خطط استمرارية الأعمال والتعافي من الكوارث» — owner decision 195 ruling 1, and this screen's
 * shape is the ONE she specified herself rather than left to the template.
 *
 * ## HER WALK, WHICH IS A DESIGN AND NOT A COMPLAINT
 *
 *     *«بدنا نعملها سلسلة بدل مهي بهذا الشكل المخربط — سلسلة في بداية الصفحة و تحت قسم التسجيل،
 *     و يكون كل جزء بالسلسلة ينضغط و يتفاعل لما احط عليه اكشن و يفتحلي صفحة بهذا القسم.»*
 *
 * — a CHAIN at the top of the page, the registration below it, every link pressable, and pressing
 * one opens that part. ⟶ Exactly `SettingsPage` plus `Stepper`, which is what §5's own table says
 * («BCP (the five scenarios as a clickable chain at the top, the plan in a panel)»).
 *
 * ## 🔴 WHAT IT REPLACES: FIVE STACKED SECTIONS
 *
 * It rendered one `<section>` per scenario, each with its own heading and table, all five on the
 * page at once — and her walk reads them back in order and then says *«شوف شكلها رسمي بيخزي فش
 * مجال … تخيل و هو ما فيها بيانات لازم انزل لتحت. هذا لو فيها بيانات بدي اقعد سنة و انا بنزل عشان
 * الاقي الي بدي اياه»*. ⟶ With plans in all five, that page is five tables deep. One at a time.
 *
 * ## ⚠️ THE CHAIN IS `Stepper`, WHICH IS DECISION 166 RULING 7's ONE PIECE
 *
 * ⛔ Not a second chain built here. `Stepper` already draws a path whose steps carry a state and
 * an `onSelect`, which is precisely «كل جزء بالسلسلة ينضغط». And the state it shows is the fact
 * this screen exists to report: a scenario WITH a plan reads `done`, one without reads `todo`, so
 * the gap her walk met — five lines of «لا توجد خطة مسجّلة» — is now the chain itself.
 *
 * ⚠️ AND THE FIVE ARE THE SERVER'S, NEVER A LIST WRITTEN HERE. `getBcpDrPlanCoverage` returns one
 * entry per scenario including the empty ones, which is what makes «كل سيناريو من السيناريوهات
 * الخمسة» true without this file knowing how many there are.
 */

/** The create panel's own key, so the one panel slot can hold either shape. */
const NEW = 'new';
const EDIT = 'edit';

const overdueStyle: CSSProperties = { color: 'var(--danger-ink)' };

function isOverdue(nextTestDueAt: string | null): boolean {
  if (!nextTestDueAt) return false;
  return new Date(nextTestDueAt).getTime() < Date.now();
}

export default function BcpDrPlansPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [coverage, setCoverage] = useState<ScenarioCoverage[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [panel, setPanel] = useState<string | null>(null);

  /** Which link of the chain is open. The first scenario until the reader presses another. */
  const [selected, setSelected] = useState<BcpDrScenario>('system_outage');

  const [scenario, setScenario] = useState<BcpDrScenario>('system_outage');
  const [rtoHours, setRtoHours] = useState('');
  const [rpoHours, setRpoHours] = useState('');
  const [testingId, setTestingId] = useState<string | null>(null);
  /** The plan being corrected. Its scenario is not: a plan for another scenario is a new plan. */
  const [editing, setEditing] = useState<BcpDrPlan | null>(null);
  const [nextTestDueAt, setNextTestDueAt] = useState('');
  /*
   * OWNER DECISION 242 — THE PLAN'S DOCUMENT. `BcpDrPlan.planDocumentId` has existed since the
   * table did and this screen neither sent it nor showed it, so a plan was two figures and no
   * plan. The file is uploaded first (`PaperUpload` → `POST /papers`) and the act names it.
   */
  const [planPaper, setPlanPaper] = useState<UploadedPaper | null>(null);

  const labels = useMemo(
    () => ({
      scenario: t('bcpScenario'),
      rtoHours: t('bcpRtoHours'),
      rpoHours: t('bcpRpoHours'),
      nextTestDueAt: t('bcpNextTestDueLabel'),
      planPaperId: t('m18cBcpDocument'),
    }),
    [t],
  );
  const refusal = useFieldErrors(labels);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const load = useCallback(async () => {
    try {
      setCoverage(await getBcpDrPlanCoverage());
      setLoadError(null);
    } catch (err) {
      setCoverage(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'bcpRefusalAct', 'bcp-dr.manage')
          : actionErrorText(err, t, 'bcpLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!user) return;
    // The async IIFE, not a bare `void load()` — `react-hooks/set-state-in-effect` refuses that.
    void (async () => {
      await load();
    })();
  }, [user, load]);

  async function onCreate(e: FormEvent): Promise<void> {
    e.preventDefault();
    refusal.clear();
    setActionError(null);
    try {
      await createBcpDrPlan({
        scenario,
        planPaperId: planPaper?.id,
        rtoHours: rtoHours ? Number(rtoHours) : undefined,
        rpoHours: rpoHours ? Number(rpoHours) : undefined,
      });
      setRtoHours('');
      setRpoHours('');
      setPlanPaper(null);
      setPanel(null);
      // The chain follows the plan that was just filed, so the reader lands on what they made.
      setSelected(scenario);
      await load();
    } catch (err) {
      refusal.capture(err, 'bcpCreateError');
    }
  }

  function openPanel(plan: BcpDrPlan | null): void {
    refusal.clear();
    setEditing(plan);
    setScenario(plan?.scenario ?? selected);
    setRtoHours(plan?.rtoHours?.toString() ?? '');
    setRpoHours(plan?.rpoHours?.toString() ?? '');
    // The box opens empty on an edit too: a document is named only when a new one is uploaded.
    setPlanPaper(null);
    setPanel(plan === null ? NEW : EDIT);
  }

  async function onEdit(plan: BcpDrPlan): Promise<void> {
    refusal.clear();
    try {
      await updateBcpDrPlan(plan.id, {
        // Left out when nothing was uploaded: the plan keeps the document it has.
        planPaperId: planPaper?.id,
        rtoHours: rtoHours === '' ? null : Number(rtoHours),
        rpoHours: rpoHours === '' ? null : Number(rpoHours),
      });
      setPlanPaper(null);
      setPanel(null);
      await load();
    } catch (err) {
      refusal.capture(err, 'm11dEditNotSaved');
    }
  }

  async function submitTest(id: string): Promise<void> {
    setActionError(null);
    try {
      await recordBcpDrPlanTest(id, new Date(nextTestDueAt).toISOString());
      setTestingId(null);
      await load();
    } catch (err) {
      setActionError(actionErrorText(err, t, 'bcpRecordTestError'));
    }
  }

  if (isLoading || !user) return null;

  /*
   * THE CHAIN — one step per scenario, from the SERVER's own coverage list.
   *
   * ⚠️ `done` MEANS «A PLAN IS ON FILE», not «tested». That is what `hasPlan` reports and it is
   * the question this screen's own heading asks; whether a plan has been TESTED is a date in its
   * row, and conflating the two would let an untested plan read as finished on the chain.
   */
  const chain: Step[] = (coverage ?? []).map((entry) => ({
    label: t(ENUM_LABEL.BcpDrScenario[entry.scenario]),
    state: entry.scenario === selected ? 'current' : entry.hasPlan ? 'done' : 'todo',
    /*
     * 🔴 THE FACT, AS THE STEP'S OWN NOTE — WALK FINDING A20, AND THE SECOND HALF OF IT.
     *
     * Her finding is that «تمّت» is a STAGES word for a thing that is not a stage, so `kind="filter"`
     * stops emitting the state words. ⚠️ But «لا توجد خطة مسجّلة» was riding in the SAME slot and
     * is not a progress claim at all — it is a fact about this scenario, and the first draft threw
     * it away with the word that was wrong.
     *
     * ⟶ `note` is the caller's own word for one box, which `filter` mode keeps for exactly this.
     *   ⛔ And it is the SHIPPED sentence, the same one the card below prints.
     */
    note: entry.hasPlan ? undefined : t('bcpNoPlanOnFile'),
    onSelect: () => {
      setSelected(entry.scenario);
      setTestingId(null);
    },
    testId: `bcp-scenario-${entry.scenario}`,
  }));

  const open = coverage?.find((entry) => entry.scenario === selected) ?? null;

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('bcpHeading')}
        description={t('bcpIntro')}
        createAction={
          /* 195/2 — the button names what it creates. «تسجيل خطة جديدة», already shipped. */
          <Button
            onClick={() => openPanel(null)}
            data-new-plan=""
          >
            {t('bcpCreateHeading')}
          </Button>
        }
        /*
         * ⛔ NO TABS. The scenarios are the CHAIN her walk asks for, drawn below as `Stepper` —
         * and a tab strip above a chain of the same five things would be the same navigation
         * twice, which is decision 153 ruling 1's defect wearing two shapes.
         */
        tabs={[]}
        activeTab=""
        onSelectTab={() => undefined}
        tabStripLabel={t('bcpHeading')}
      >
        {loadError ? <ErrorState title={loadError} /> : null}
        {actionError ? <ErrorState title={actionError} /> : null}

        {coverage === null ? (
          loadError ? null : (
            <SkeletonList rows={5} label={t('bcpLoading')} />
          )
        ) : (
          <>
            {/*
              «سلسلة في بداية الصفحة … و يكون كل جزء بالسلسلة ينضغط» — her words, and `Stepper`'s
              own `onSelect` is exactly that. The state on each link is whether a plan is on file,
              so the five «لا توجد خطة مسجّلة» lines her walk read back are the chain now.
            */}
            <Card>
              <Stepper
                steps={chain}
                pathLabel={t('bcpHeading')}
                stateLabels={{
                  skipped: t('commonStageSkipped'),
                  done: t('commonStageDone'),
                  current: t('commonStageCurrent'),
                  todo: t('bcpNoPlanOnFile'),
                }}
                /* Walk pattern n9 (A20): pressing a scenario FILTERS this page to it. An
                   unselected scenario that has a plan is not a stage that is <<done>>. */
                kind="filter"
                data-bcp-chain=""
              />
            </Card>

            {open === null ? null : (
              <Card
                title={t(ENUM_LABEL.BcpDrScenario[open.scenario])}
                /*
                 * ⛔ NO BADGE — OWNER DECISION 199 RULING 2, ITEM 14: «the empty state prints
                 * «— لا توجد خطة مسجّلة» twice».
                 *
                 * It did: a warning badge in the card's own actions AND the `EmptyState` below it,
                 * which is the same four words twice inside one card (decision 153 ruling 1). The
                 * `EmptyState` is the one that belongs — it sits where the table would be, which
                 * is where a reader looks for the plan.
                 *
                 * ⚠️ AND THE CHAIN ABOVE ALREADY MARKS IT: a scenario with no plan is a `todo`
                 * step carrying this same sentence as its state word, so the fact is on screen
                 * three times before this card is even opened.
                 */
                padded={false}
              >
                {open.plans.length === 0 ? (
                  <EmptyState title={t('bcpNoPlanOnFile')} />
                ) : (
                  <Table>
                    <thead>
                      <Tr>
                        <Th>{t('bcpColRto')}</Th>
                        <Th>{t('bcpColRpo')}</Th>
                        <Th>{t('bcpColLastTested')}</Th>
                        <Th>{t('bcpColNextTestDue')}</Th>
                        <Th>{t('m18cBcpDocument')}</Th>
                        <Th>{t('commonActions')}</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {open.plans.map((plan: BcpDrPlan) => (
                        <Tr key={plan.id}>
                          <Td>{plan.rtoHours ?? t('commonNotApplicable')}</Td>
                          <Td>{plan.rpoHours ?? t('commonNotApplicable')}</Td>
                          <Td>
                            {/*
                              The two absence words here are the OWNER'S, supplied after this
                              screen stopped rather than guessed — «غير مجدول» is masculine,
                              agreeing with «الفحص», where the byte-identical English twin one
                              screen over (`vendNotScheduled`) carries the FEMININE «غير مجدولة».
                              Her form is the twin minus its taa marbuta, which is precisely why it
                              was not derivable: a one-character cut that changes grammatical
                              gender is morphology.
                            */}
                            {plan.lastTestedAt
                              ? formatDate(plan.lastTestedAt, language)
                              : t('bcpNeverTested')}
                          </Td>
                          <Td>
                            {plan.nextTestDueAt ? (
                              <span style={isOverdue(plan.nextTestDueAt) ? overdueStyle : undefined}>
                                {formatDate(plan.nextTestDueAt, language)}
                                {isOverdue(plan.nextTestDueAt) ? ` ${t('statusOverdue')}` : ''}
                              </span>
                            ) : (
                              t('bcpNoTestScheduled')
                            )}
                          </Td>
                          {/*
                            OWNER DECISION 242 — the plan's document on the plan's own row: opened
                            from here where a file is held, and SAID to be missing where it is not.
                            `PaperOpen` words an old reference that has no file behind it.
                          */}
                          <Td data-plan-document={plan.id}>
                            {plan.planDocument === null ? (
                              t('m18cBcpNoDocument')
                            ) : (
                              <PaperOpen
                                doc={plan.planDocument}
                                fetchPaper={() => openBcpDrPlanDocument(plan.id)}
                                testId={`bcp-plan-document-${plan.id}`}
                              />
                            )}
                          </Td>
                          <Td>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openPanel(plan)}
                              data-edit-plan={plan.id}
                            >
                              {t('m11dEditPlan')}
                            </Button>
                            {testingId === plan.id ? (
                              <>
                                <Field label={t('bcpNextTestDueLabel')} name="nextTestDueAt">
                                  {(p) => (
                                    <DateInput
                                      {...p}
                                      name="nextTestDueAt"
                                      value={nextTestDueAt}
                                      onChange={(e) => setNextTestDueAt(e.target.value)}
                                    />
                                  )}
                                </Field>
                                <Button size="sm" onClick={() => void submitTest(plan.id)}>
                                  {t('commonSave')}
                                </Button>
                              </>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setTestingId(plan.id);
                                  setNextTestDueAt('');
                                }}
                              >
                                {t('bcpRecordTestButton')}
                              </Button>
                            )}
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>
            )}
          </>
        )}

        {/*
          THE REGISTRATION, «تحت قسم التسجيل» — in the side panel her closing summary asks every
          create form to live in, opened by the named button in the header.

          ⚠️ The scenario defaults to the chain's own selection, so pressing «تسجيل خطة جديدة»
          while «هجوم سيبراني» is open files a plan for THAT scenario. The field is still a
          control, because a reader may mean another one.
        */}
        {/* The bell opens the plan a document was left for, once the plans are here to be found. */}
        {coverage === null ? null : (
          <OpenForUnsavedPaper
            onArrive={(address) => {
              const id = address.get('plan');
              openPanel(
                coverage
                  .flatMap((entry) => entry.plans)
                  .find((plan) => plan.id === id) ?? null,
              );
            }}
          />
        )}
        <SidePanel
          open={panel !== null}
          heading={t(editing ? 'm11dEditPlan' : 'bcpCreateHeading')}
          closeLabel={t('commonClose')}
          onClose={() => setPanel(null)}
          testId="bcp-create-panel"
        >
          <Form
            labels={labels}
            serverError={refusal.fieldError}
            onValidSubmit={(e) =>
              void (editing ? onEdit(editing) : onCreate(e))
            }
            data-create-plan=""
          >
            {refusal.banner ? <Note tone="warning">{refusal.banner}</Note> : null}
            <FormGrid>
              <Field label={t('bcpScenario')} name="scenario">
                {(p) => editing ? (
                  <output {...p}>
                    {t(ENUM_LABEL.BcpDrScenario[editing.scenario])}
                  </output>
                ) : (
                  <Select
                    {...p}
                    name="scenario"
                    value={scenario}
                    onChange={(e) => setScenario(e.target.value as BcpDrScenario)}
                  >
                    {BCP_DR_SCENARIOS.map((s) => (
                      <option key={s} value={s}>
                        {t(ENUM_LABEL.BcpDrScenario[s])}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={t('bcpRtoHours')} name="rtoHours">
                {(p) => (
                  <TextInput
                    {...p}
                    name="rtoHours"
                    type="number"
                    min={0}
                    value={rtoHours}
                    onChange={(e) => setRtoHours(e.target.value)}
                  />
                )}
              </Field>
              <Field label={t('bcpRpoHours')} name="rpoHours">
                {(p) => (
                  <TextInput
                    {...p}
                    name="rpoHours"
                    type="number"
                    min={0}
                    value={rpoHours}
                    onChange={(e) => setRpoHours(e.target.value)}
                  />
                )}
              </Field>
            </FormGrid>
            {/*
              OWNER DECISION 242 — the plan's document. Optional: a plan may be registered with
              its two figures today and its document when it is signed. On an edit the box is
              for a NEW document, and says that it takes the place of the current one.
            */}
            <PaperUpload
              label={t('m18cBcpDocument')}
              name="planPaperId"
              value={planPaper}
              onChange={setPlanPaper}
              error={refusal.fieldError('planPaperId')}
              formAddress={`/bcp-dr-plans?plan=${editing?.id ?? 'new'}`}
              testId="bcp-plan-paper"
            />
            {editing?.planDocument ? (
              <Note tone="neutral" data-plan-replace-hint="">
                {t('m18cBcpReplaceHint')}
              </Note>
            ) : null}
            {/* A file still going up holds the form by itself: `FileChoice` marks its own box. */}
            <Button type="submit" variant="primary" data-act-submit="">
              {editing ? t('commonSave') : t('bcpSubmitButton')}
            </Button>
          </Form>
        </SidePanel>
      </SettingsPage>
    </main>
  );
}
