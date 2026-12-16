'use client';

import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  listNeedsAssessments,
  type NeedsAssessment,
} from '../../../lib/needs-assessment/needs-assessment-api';
import { ApiError } from '../../../lib/auth/api-client';
import { Button } from '../../../components/ui';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

/*
 * 🔴 §5 — THIS SCREEN IS A قائمة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * It drew a grid of pressable cards with no create control, no paging line and no column
 * headings — and `check:section-5-worklist` carried a DECLARED list of 76 routes that did not
 * include it, so «76 of 76» was true while thirty-five screens wore no board and were absent
 * from the list that would have said so. That gate reads the FILESYSTEM now.
 */
export default function NeedsAssessmentsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t, tPlural } = useLanguage();

  const [assessments, setAssessments] = useState<NeedsAssessment[] | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setAssessments(await listNeedsAssessments());
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'naRefusalAct', 'needs-assessment.read')
          : actionErrorText(err, t, 'naLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('naHeading')}
        description={t('naIntro')}
        createAction={
          /*
           * ⚠️ THE CREATE CONTROL IS A LINK, NOT A PANEL, AND THAT IS A MEASUREMENT.
           * A needs assessment is a multi-step interview over a chosen customer's risk profile;
           * `/needs-assessments/new` is 248 lines of it, which is why that route is DECLARED in
           * `section-5-worklist.py` as a create FORM rather than converted to a board. 195/2 is
           * about where the control SITS and what it is called, not about what opens.
           *
           * ⛔ `null` for a reader who may not start one — and before row 9c this screen carried
           * NO create control at all, so the only way in was the nav rail.
           */
          hasPermission(user, 'needs-assessment.create') ? (
            <Button
              onClick={() => router.push('/needs-assessments/new')}
              data-new-needs-assessment=""
            >
              {t('nanHeading')}
            </Button>
          ) : null
        }
        list={{
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          /*
           * ⚠️ NO MIDDLE COLUMNS, AND THAT IS A MEASUREMENT RATHER THAN A SIMPLIFICATION.
           * The two facts the cards carried beside the customer are both SENTENCES that say
           * what they are -- a plural count of recommended coverage lines, and «last updated:
           * {date}» -- so a column heading over either would be a second label for a string
           * that already carries its own. They go in `meta`, which this primitive documents as
           * exactly that: a quieter line under the name holding a short fact about the row.
           *
           * ⛔ AND NO HEADING WAS INVENTED FOR THEM. The dictionary has no generic «updated»
           * or «coverage lines» column word, and a heading is not a refusal sentence, so
           * decision 180 ruling 1 does not authorise writing one here.
           */
          columns: [],
          rows:
            assessments?.map((a) => ({
              id: a.id,
              /*
               * 🔴 THE CUSTOMER IS THE NAME AND THE STATUS IS THE STAGE. The cards had it the
               * other way round — a bold «الحالة: مسوّدة» with the customer in a muted line
               * under it — so a reader scanning for a customer read a column of repeated status
               * words and had to look below each one for the thing they came for.
               */
              name: a.customer?.legalName ?? t('commonNameNotResolved'),
              href: `/needs-assessments/${a.id}`,
              stage: t(ENUM_LABEL.NeedsAssessmentStatus[a.status]),
              meta: (
                <>
                  {tPlural(
                    'naCoverageLinesRecommended',
                    a.recommendedCoverageLines.length,
                  )}
                  {' · '}
                  {/* OWNER DECISION 153 §٢ row ١٥ -- the row still says when it last moved. */}
                  {t('naListUpdatedLabel', {
                    date: formatDate(a.updatedAt, language),
                  })}
                </>
              ),
              cells: [],
            })) ?? null,
          loadError,
          page: 0,
          pageSize: assessments?.length ?? 0,
          total: assessments?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('policiesCustomerLabel'),
            stage: t('commonStatusLabel'),
            empty: t('naNone'),
            stripLabel: t('naHeading'),
            terminalStripLabel: t('naHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('naLoading'),
          },
          testId: 'needs-assessments',
        }}
      />
    </main>
  );
}
