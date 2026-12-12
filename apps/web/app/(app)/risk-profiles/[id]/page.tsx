'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { RiskSurvey } from '../../../../components/risk-profile/RiskSurvey';
import type { RiskProfileWithSurvey } from '../../../../lib/risk-profile/risk-profile-api';
import { RecordPage } from '../../../../components/templates';
import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { hasPermission } from '../../../../lib/auth/permissions';
import { useLanguage } from '../../../../lib/i18n/language-context';

export default function RiskProfileSurveyPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();

  const [profile, setProfile] = useState<RiskProfileWithSurvey | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  /*
   * 🔴 THE BACK BUTTON IS THE SHELL'S BREADCRUMB NOW — the `/rfqs/[id]` precedent.
   *
   * This screen drew its own raw `<button>` reading «← العودة إلى المواقع», and `AppNavbar`
   * renders a `Breadcrumb` fed by `RecordTrailProvider` on every screen — so the back control was
   * a second navigation affordance beside one the product already draws.
   *
   * ⚠️ AND THE CRUMB NAMES ITS DESTINATION RATHER THAN SAYING «BACK», which is what a crumb is:
   * `navRiskSurveys` is the nav's own word for where this survey came from. ⛔ No new Arabic —
   * the same call `/rfqs/[id]` records, whose own crumb uses `navOpportunitiesMarket` for exactly
   * this reason.
   *
   * ⚠️ AND THE `?customerId=` SURVIVES. The old button carried it so a reader went back to THIS
   * customer's sites rather than to every site in the office, and `RecordCrumb.href` is a plain
   * path, so the query string travels unchanged.
   *
   * ⛔ `rpdBackToSites` stays in the dictionary unrendered — the `oppListCustomerLabel` precedent:
   * her Arabic is not deleted because a control was removed.
   *
   * 🔴 THE TRAIL ENDS WITH THIS RECORD, AND THAT IS LOAD-BEARING. `Breadcrumb` renders a
   * crumb as a LINK only while `crumb.href && i < crumbs.length - 1` — the last crumb is
   * the page the reader is on, and a link to here is a link to nowhere (182 ruling 6). So a
   * ONE-crumb trail is rendered as plain text and the reader gets no link at all, which is
   * what my first version shipped and what this screen's own spec caught.
   */
  usePublishRecordTrail(
    profile
      ? [
          {
            label: t('navRiskSurveys'),
            href: `/risk-profiles?customerId=${profile.customerId}`,
          },
          { label: profile.siteLabel ?? t('rpdHeading') },
        ]
      : [],
  );

  if (isLoading || !user) return null;

  /*
   * ROW 12 — `risk-profile.update`, NOT `.create`. Fixed 2026-11-06 (module 0-c batch 6b).
   *
   * This read `risk-profile.create` and is passed to `<RiskSurvey canEdit>`, where it gates the
   * asset add / edit / delete controls — and all THREE of those routes enforce
   * `risk-profile.update` (`risk-profile.controller.ts` :66 :78 :90). `.create` guards one route,
   * `POST /risk-profiles`, which this screen does not call at all.
   *
   * BOTH DIRECTIONS WERE WRONG AT ONCE, which is what makes a mismatch worth fixing rather than
   * tidying: a role holding `.update` and not `.create` could not SEE the controls it is entitled
   * to use, and a role holding `.create` and not `.update` saw them and was answered 403.
   *
   * INVISIBLE UNDER THE SEED, and that is why it survived: measured 2026-11-06, both codes are
   * granted to exactly `[SALES, PLACEMENT]`, so no seeded role can tell them apart. It goes live
   * the first time an office defines a role holding one — which is the whole point of
   * office-scoped RBAC.
   *
   * NOT widened to `hasAnyPermission([create, update])`: that would offer the control to a holder
   * of `.create` who the route still refuses, which is the same defect wearing a fix.
   */
  const canEdit = hasPermission(user, 'risk-profile.update');

  const recordName = profile?.siteLabel
    ? t('rpdHeadingWithSite', { site: profile.siteLabel })
    : t('rpdHeading');

  return (
    <main style={pageStackStyle}>
      {/*
        * `RecordPage` — owner decision 195 ruling 1. This screen shows ONE risk profile and its
        * survey, which is the record template's own subject; it was a bare `<h1>` over a faded
        * `<p>` over the survey.
        *
        * 🔴 AND THE PRIOR-CLAIMS LINE WAS FADED WITH `opacity: 0.8` — on a risk survey, the
        * sentence summarising what has already been claimed against this site, made the least
        * legible thing above it. It is a HEAD FACT now, which is where decision 182 ruling 4 puts
        * «the two most important facts» about a record.
        *
        * ⛔ NO STATUS BADGE, measured: `RiskProfileWithSurvey` carries no status field — a profile
        * is a survey in progress or a survey done, and nothing on the wire says which. A badge
        * invented here would assert a state the data does not carry.
        *
        * ⛔ AND NO JOURNEY AND NO TABS: one pane, and a risk profile has no path anybody walks it
        * along. `RecordPage` takes `[]` for both precisely so a thin record is expressible without
        * claiming a stage it has not reached.
        */}
      <RecordPage
        monogram={(profile?.siteLabel ?? recordName).trim().slice(0, 2)}
        name={<bdi>{recordName}</bdi>}
        status={null}
        facts={
          profile?.priorClaimsHistorySummary
            ? [
                {
                  label: null,
                  value: t('rpdPriorClaims', {
                    summary: profile.priorClaimsHistorySummary,
                  }),
                },
              ]
            : []
        }
        primaryAction={null}
        moreActions={null}
        journey={[]}
        journeyLabels={null}
        tabs={[]}
        activeTab={null}
        onSelectTab={() => undefined}
        tabStripLabel={recordName}
      >
        <RiskSurvey
          riskProfileId={params.id}
          canEdit={canEdit}
          onLoaded={setProfile}
        />
      </RecordPage>
    </main>
  );
}
