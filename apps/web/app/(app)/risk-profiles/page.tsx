'use client';

import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SentenceWithLink } from '../../../components/ui/SentenceWithLink';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  createRiskProfile,
  getConsolidatedRiskProfiles,
  listRiskProfiles,
  type ConsolidatedSurvey,
  type RiskProfile,
} from '../../../lib/risk-profile/risk-profile-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  buttonStyle,
  errorStyle,
  inputStyle,
  labelStyle,
} from '../../../components/auth/auth-form.styles';
import {
  ErrorState,
  PageHeader,
  SkeletonList,
  Form,
} from '../../../components/ui';
import { pageStackStyle, sectionStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import {
  siteCardStyle,
  summaryFigureLabelStyle,
  summaryFigureValueStyle,
  summaryGridStyle,
  summaryPanelStyle,
} from '../../../components/risk-profile/risk-profile.styles';
import { Button, Field, TextInput } from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { useLanguage } from '../../../lib/i18n/language-context';
import {
  loadIndependently,
  namedFailures,
} from '../../../lib/load-independently';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { ChooseCustomerFirst } from '../../../components/customer/ChooseCustomerFirst';


function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={summaryFigureLabelStyle}>{label}</div>
      <div style={summaryFigureValueStyle}>{value}</div>
    </div>
  );
}

function ConsolidatedPanel({ survey }: { survey: ConsolidatedSurvey }) {
  const { t, tPlural } = useLanguage();
  const c = survey.consolidated;
  return (
    <div style={summaryPanelStyle}>
      <strong>
        {t('rpConsolidatedSumInsured')} ({tPlural('rpSiteCount', c.siteCount)})
      </strong>
      <p style={{ opacity: 0.7, margin: '0.25rem 0 0', fontSize: '0.85rem' }}>
        {t('rpIntro')}
      </p>
      <div style={summaryGridStyle}>
        <Figure label={t('rpColProperty')} value={c.propertySumInsured} />
        <Figure
          label={t('rpColBusinessInterruption')}
          value={c.businessInterruptionSumInsured}
        />
        <Figure label={t('rpColTotal')} value={c.totalSumInsured} />
        <Figure
          label={t('rpColIndemnityPeriod')}
          value={
            c.indemnityPeriodMonths == null
              ? '—'
              : `${c.indemnityPeriodMonths} months`
          }
        />
        <Figure label={t('rpColFleetVehicles')} value={String(c.fleetVehicleCount)} />
      </div>
    </div>
  );
}

function RiskProfilesForCustomer({ customerId }: { customerId: string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const { user } = useAuth();

  const [profiles, setProfiles] = useState<RiskProfile[] | null>(null);
  const [consolidated, setConsolidated] = useState<ConsolidatedSurvey | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const [siteLabel, setSiteLabel] = useState('');
  const [priorClaims, setPriorClaims] = useState('');
  const [creating, setCreating] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const canEdit =
    hasPermission(user, 'risk-profile.create');

  /*
   * ITEM 8 — the records and the consolidated roll-up are two reads, and losing one used to lose
   * both. A 403 keeps its refusal sentence, because a reader who holds neither code needs the code
   * named rather than a list of panels.
   */
  const load = useCallback(async () => {
    const { values, failures } = await loadIndependently([
      {
        key: 'profiles',
        label: t('rpListProfiles'),
        load: () => listRiskProfiles(customerId),
      },
      {
        key: 'consolidated',
        label: t('rpListConsolidated'),
        load: () => getConsolidatedRiskProfiles(customerId),
      },
    ]);
    if (values.profiles) setProfiles(values.profiles as RiskProfile[]);
    if (values.consolidated)
      setConsolidated(values.consolidated as ConsolidatedSurvey);

    const refused = failures.find(
      (f) => f.error instanceof ApiError && f.error.status === 403,
    );
    const missing = failures.find(
      (f) => f.error instanceof ApiError && f.error.status === 404,
    );
    setLoadError(
      failures.length === 0
        ? null
        : failures.length === 2 && refused
          ? permissionRefusal(t, 'rpRefusalAct', 'risk-profile.read')
          : missing && failures.length === 2
            ? t('rpCustomerNotFound')
            : `${t('commonListsMissing')} ${namedFailures(failures)}`,
    );
  }, [customerId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, t]);

  async function handleAddSite(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      await createRiskProfile({
        customerId,
        siteLabel: siteLabel || undefined,
        priorClaimsHistorySummary: priorClaims || undefined,
      });
      setSiteLabel('');
      setPriorClaims('');
      await load();
    } catch (err) {
      setCreateError(
        actionErrorText(err, t, 'rpAddSiteError'),
      );
    } finally {
      setCreating(false);
    }
  }

  /*
   * ITEM 8, SECOND HALF — the loader stopped discarding what resolved, and this early return was
   * still throwing it away one layer down.
   *
   * `if (loadError) return <alert/>` replaced the WHOLE page, so a refused roll-up blanked the site
   * list that had arrived — the same defect as the `Promise.all`, surviving in the render, where the
   * loader measurement cannot see it. It is now conditional on there being nothing to show: a reader
   * who holds neither code gets the full-page refusal naming the code, and a reader who lost ONE
   * read keeps the page with the sentence above it. This is what the loader's own header means by
   * not deciding a screen's empty state from one layer away — the decision belongs here, and here it
   * is two different answers.
   */
  if (loadError && !profiles) {
    return (
      <ErrorState title={loadError} />
    );
  }
  if (!profiles) return <SkeletonList rows={4} label={t('rpLoading')} />;

  return (
    <ListPage
      title={t('rpSurveysHeading')}
      description={t('rpSurveysIntro')}
      createAction={
        /*
         * ⛔ `null` WHERE THIS READER MAY NOT ADD A SITE — the frontend directive's rule, and the
         * same `risk-profile.create` the old form was wrapped in.
         */
        canEdit ? (
          <Button onClick={() => setPanelOpen(true)} data-new-site="">
            {t('rpAddSiteButton')}
          </Button>
        ) : null
      }
      above={
        <>
          {/*
            🔴 ITEM 8 AGAIN, AND MY OWN CONVERSION PUT THE DEFECT BACK FOR AN HOUR. The sentence
            belongs HERE, above the list, and `list.loadError` must stay null — because `Pipeline`
            renders its load error IN PLACE OF the table, so handing it the roll-up's refusal
            blanked the site list under a sentence about a different read. That is exactly the
            state this screen's own guard above was written to prevent, arriving one layer down.
            ⚠️ The spec named it: «ITEM 8 — one refused read names ITSELF and leaves the other
            rendered» went red, and nothing else would have said so.
          */}
          {loadError ? <ErrorState title={loadError} /> : null}
          {/*
           * ⚠️ THE CONSOLIDATED FIGURES STAY ABOVE THE LIST, which is what they are about: they
           * are one reading OF the sites below, not a row among them. ⛔ Not a KPI tile either —
           * this is a قائمة, and the panel carries five figures with their own labels.
           */}
          {consolidated && profiles.length > 0 ? (
            <ConsolidatedPanel survey={consolidated} />
          ) : null}
        </>
      }
      list={{
        stages: [],
        selected: PIPELINE_ALL_OPEN,
        onSelectStage: () => undefined,
        columns: [t('rpPriorClaimsField')],
        rows: profiles.map((profile) => ({
          id: profile.id,
          /*
           * No fallback. `siteLabel` is REQUIRED as of migration 20261104100000, so there is no
           * unlabelled state to render — the branch was deleted rather than given better text,
           * because nothing else on this row is a name a person recognises. It printed a truncated
           * uuid, and the aria-label beside it printed the FULL uuid to a screen reader.
           */
          name: profile.siteLabel,
          href: `/risk-profiles/${profile.id}`,
          cells: [
            /*
             * ⚠️ THE PRIOR-CLAIMS SUMMARY WAS FADED WITH `opacity: 0.7` under the site's name —
             * the one fact distinguishing two sites, made the least legible thing on the card.
             * As a cell it is drawn in the table's own ink under its own heading.
             */
            profile.priorClaimsHistorySummary
              ? t('rpPriorClaims', { summary: profile.priorClaimsHistorySummary })
              : '—',
          ],
        })),
        /*
         * ⛔ NULL, DELIBERATELY — the sites LOADED. See the note in `above`: this slot replaces the
         * table with an error, and the only failure this screen can meet here is the roll-up's.
         */
        loadError: null,
        page: 0,
        pageSize: profiles.length,
        total: profiles.length,
        onPageChange: () => undefined,
        labels: {
          name: t('rpSitesHeading'),
          empty: t('rpNoProfileYet'),
          stripLabel: t('rpSurveysHeading'),
          terminalStripLabel: t('rpSurveysHeading'),
          stageStates: {
            done: t('commonStageDone'),
            current: t('commonStageCurrent'),
            todo: t('commonStageTodo'),
          },
          busy: t('rpLoading'),
        },
        panel: {
          open: panelOpen,
          heading: t('rpAddSiteHeading'),
          closeLabel: t('commonClose'),
          onClose: () => setPanelOpen(false),
          children: (
            <Form
              labels={{ priorClaims: t('rpPriorClaimsField'), siteLabel: t('rpSiteLabelField') }}
              onValidSubmit={(e) => void handleAddSite(e)} style={rpPanelFormStyle}>
              <Field label={t('rpSiteLabelField')} name="siteLabel" required>
                {(p) => (
                  <TextInput
                    {...p}
                    name="siteLabel"
                    dir="auto"
                    value={siteLabel}
                    onChange={(e) => setSiteLabel(e.target.value)}
                    placeholder={t('rpSitePlaceholder')}
                  />
                )}
              </Field>
              <Field label={t('rpPriorClaimsField')} name="priorClaims">
                {(p) => (
                  <TextInput
                    {...p}
                    name="priorClaims"
                    dir="auto"
                    value={priorClaims}
                    onChange={(e) => setPriorClaims(e.target.value)}
                  />
                )}
              </Field>
              {createError ? <ErrorState title={createError} /> : null}
              <Button type="submit" disabled={creating}>
                {creating ? t('rpAddingButton') : t('rpAddSiteButton')}
              </Button>
            </Form>
          ),
        },
        testId: 'risk-profiles',
      }}
    />
  );
}

/** The panel's own column. */
const rpPanelFormStyle = { display: 'grid', gap: 'var(--space-3)' } as const;

function RiskProfilesFlow() {
  const router = useRouter();
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const customerId = searchParams.get('customerId') ?? '';

  if (!customerId) {
    /*
     * 🔴 WALK FINDING M18 — «أبواب لا تؤدّي». This returned a sentence telling the reader
     * to open the screen from `/customers` and come back, which made the nav item a door
     * that leads nowhere — pattern ن١٠, «شاشات في القائمة لا تُستعمَل منها».
     *
     * ⟶ The reader chooses the customer HERE now. ⛔ Not an office-wide list: that is a
     *   list widening and decision 170 ruling 1 reserves it to the owner — and this
     *   message's own walk finding K2 was answered the same way, with a picker rather
     *   than a widened `/policies`.
     *
     * ⚠️ AND THE OLD SENTENCE IS KEPT, demoted under the picker: arriving from a
     *   customer's own file is still a route, and it was never wrong — only lonely.
     */
    return (
      <ChooseCustomerFirst
        headingKey="rpSurveysHeading"
        introKey="rpSurveysIntro"
        sentenceKey="rpNoCustomerSelected"
        basePath="/risk-profiles"
        testId="risk-profiles"
      />
    );
  }

  return <RiskProfilesForCustomer customerId={customerId} />;
}

/*
 * 🔴 §5 — THIS SCREEN IS A قائمة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * A consolidated panel, then an `<h2>` over a column of pressable cards, then a second `<h2>` over
 * a bare `<form>` of raw `<label>`/`<input>` pairs — so the site a reader came to open sat between
 * a figure panel and a create form, and the one fact distinguishing two sites was faded to 0.7.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 */
export default function RiskProfilesPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        ⚠️ NO `PageHeader` HERE ANY MORE — `ListPage` draws the screen's name and sentence itself,
        and drawing both put two headings in one viewport (153/1). The «choose a customer first»
        state keeps one, because no list exists to head it.
      */}
      <Suspense fallback={null}>
        <RiskProfilesFlow />
      </Suspense>
    </main>
  );
}
