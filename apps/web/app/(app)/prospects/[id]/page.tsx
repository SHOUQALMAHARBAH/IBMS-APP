'use client';

import { useCallback, useEffect, useState } from 'react';
import { organisationInitials } from '../../../../lib/i18n/initials';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { getProspect, type Prospect } from '../../../../lib/prospect/prospect-api';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import { Button, ErrorState } from '../../../../components/ui';
import { RecordPage } from '../../../../components/templates';
import { usePublishRecordTrail } from '../../../../components/app/record-trail';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { useLanguage } from '../../../../lib/i18n/language-context';
import {
  profileFieldLabelStyle,
  profileFieldValueStyle,
  profileGridStyle,
} from '../../../../components/prospect/prospect.styles';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { hasPermission, reachesElsewhere } from '../../../../lib/auth/permissions';
import { TransferOwnerAction } from '../../../../components/transfer/TransferOwnerAction';

function ProfileField({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div>
      <div style={profileFieldLabelStyle}>{label}</div>
      <div style={profileFieldValueStyle}>
        <bdi>{value ?? '—'}</bdi>
      </div>
    </div>
  );
}

export default function ProspectProfilePage() {
  const { t } = useLanguage();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();

  const [prospect, setProspect] = useState<Prospect | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadProspect = useCallback(async () => {
    try {
      const result = await getProspect(params.id);
      setProspect(result);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        (isPermissionRefused(err) || (err instanceof ApiError && err.status === 404))
          ? t('prosdNotFound')
          : actionErrorText(err, t, 'prosdLoadError'),
      );
    }
  }, [params.id, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await loadProspect();
    })();
  }, [user, loadProspect, t]);

  /*
   * 🔴 THE BACK BUTTON IS THE SHELL'S BREADCRUMB NOW — the `/rfqs/[id]` precedent.
   *
   * This drew its own raw `<button>` reading «← العودة إلى القائمة», and `AppNavbar` renders a
   * `Breadcrumb` fed by `RecordTrailProvider` on every screen, so the control was a second
   * navigation affordance beside one the product already draws.
   *
   * ⚠️ AND THE CRUMB NAMES ITS DESTINATION rather than saying «back», which is what a crumb is:
   * `navProspects` is the nav's own word for where this profile came from. ⛔ No new Arabic.
   *
   * ⛔ `prospdBackToList` stays in the dictionary unrendered — the `oppListCustomerLabel`
   * precedent: her Arabic is not deleted because a control was removed.
   *
   * 🔴 THE TRAIL ENDS WITH THIS RECORD, AND THAT IS LOAD-BEARING. `Breadcrumb` renders a
   * crumb as a LINK only while `crumb.href && i < crumbs.length - 1` — the last crumb is
   * the page the reader is on, and a link to here is a link to nowhere (182 ruling 6). So a
   * ONE-crumb trail is rendered as plain text and the reader gets no link at all, which is
   * what my first version shipped and what this screen's own spec caught.
   */
  usePublishRecordTrail(
    prospect
      ? [
          { label: t('navProspects'), href: '/prospects' },
          { label: prospect.companyName },
        ]
      : [],
  );

  if (isLoading || !user) return null;

  /*
   * ⚠️ `ENUM_LABEL.ProspectStatus` IS `Labels<string>`, NOT A TOTAL MAP — measured, it carries
   * exactly one member (`qualifying`). So a prospect in any other state resolved to no key, and
   * `t()` on a missing key renders NOTHING: the screen printed «الحالة:» with nothing after it.
   *
   * ⟶ The badge is withheld instead, which says «this record has no state we can word» rather
   * than «this record has no state». ⛔ And no word is invented for a status nobody has named.
   */
  const statusKey = prospect
    ? ENUM_LABEL.ProspectStatus[prospect.status]
    : undefined;

  return (
    <main style={pageStackStyle}>
      {loadError ? <ErrorState title={loadError} /> : null}

      {prospect ? (
        /*
         * `RecordPage` — owner decision 195 ruling 1. This was a bare `<h1>` over a faded `<p>`
         * over a flat grid of eight fields.
         *
         * 🔴 AND THE STATUS WAS FADED WITH `opacity: 0.8` — the one line saying where this
         * prospect has got to, made the least legible thing under its own name. It is the
         * record's STATUS BADGE now, which is what the head is for.
         *
         * ⚠️ THREE FACTS IN THE HEAD AND FIVE IN THE PANE, each in exactly ONE place. Decision
         * 182 ruling 4 asks the head for «the two most important facts» and the board draws
         * three; ⛔ repeating them below would be decision 153 ruling 1's two copies in one
         * viewport. The three chosen answer «who is this and what is it worth» — the sector, the
         * location and the expected premium.
         *
         * ⛔ NO JOURNEY AND NO TABS: a prospect is one pane, and `RecordPage` takes `[]` for both
         * precisely so a thin record is expressible without claiming a stage it has not reached.
         */
        <RecordPage
          monogram={organisationInitials(prospect.companyName)}
          name={<bdi>{prospect.companyName}</bdi>}
          status={
            statusKey
              ? /* `info`, not `success`: qualifying is work in progress, and a green badge would
                   read as «this prospect is won». */
                { label: t(statusKey), tone: 'info' }
              : null
          }
          facts={[
            { label: t('prosdColSector'), value: prospect.sector ?? '—' },
            { label: t('prosdColLocation'), value: prospect.location ?? '—' },
            {
              label: t('prosdColExpectedPremium'),
              value: prospect.expectedPremium ?? '—',
            },
          ]}
          primaryAction={
            prospect.customerId && reachesElsewhere.aCustomersFile(user) ? (
              <Button
                onClick={() => router.push(`/customers/${prospect.customerId}`)}
                variant="secondary"
                data-testid="prospect-open-customer"
              >
                {t('c1ProspectOpenCustomer')}
              </Button>
            ) : !prospect.customerId &&
              prospect.salesOwnerUserId === user.id &&
              reachesElsewhere.registeringACustomer(user) ? (
              <Button
                onClick={() => router.push(`/customers/new?prospect=${prospect.id}`)}
                variant="primary"
                data-testid="prospect-to-customer"
              >
                {t('c1ProspectToCustomer')}
              </Button>
            ) : null
          }
          /*
            «نقل العميل» — OWNER DECISIONS 185 AND 187. The same component and the same shape as
            the customer file and the lead (her ruling 2); ⛔ absent entirely without
            `customer.owner.transfer`, never disabled.

            ⚠️ `PROSPECT` maps to `salesOwnerUserId`, not `ownerUserId` — the server's
            `OWNER_COLUMN` map is what knows that, and it is a total `Record` so a fourth record
            kind cannot be added without naming its column.

            ⚠️ AND IT IS `moreActions` RATHER THAN `primaryAction`: transferring the owner is not
            this record's next step, and `RecordPage`'s primary slot is decision 182 ruling 5's ONE
            act. It also loses its own `transferActionRowStyle` wrapper, the template owning the
            spacing of its own action area.
          */
          moreActions={
            <TransferOwnerAction
              kind="PROSPECT"
              recordId={prospect.id}
              canTransfer={hasPermission(user, 'customer.owner.transfer')}
              currentOwnerName={prospect.salesOwnerName ?? null}
              currentOwnerUserId={prospect.salesOwnerUserId}
              onTransferred={() => {
                void loadProspect();
              }}
            />
          }
          journey={[]}
          journeyLabels={null}
          tabs={[]}
          activeTab={null}
          onSelectTab={() => undefined}
          tabStripLabel={prospect.companyName}
        >
          <div style={profileGridStyle}>
            <ProfileField label={t('prosdColActivity')} value={prospect.activity} />
            <ProfileField label={t('prosdColEmployeeCount')} value={prospect.employeeCount} />
            <ProfileField label={t('prosdColBusinessSize')} value={prospect.businessSize} />
            <ProfileField label={t('prosdColContactPerson')} value={prospect.contactPerson} />
            <ProfileField
              label={t('prosdColProductsOfInterest')}
              value={prospect.productsOfInterest.length > 0 ? prospect.productsOfInterest.join(', ') : null}
            />
          </div>
        </RecordPage>
      ) : null}
    </main>
  );
}
