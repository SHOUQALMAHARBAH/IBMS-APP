'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  createFilledForm,
  getApplicationChoices,
  listFilledForms,
  type ApplicationKind,
  type ApplicationOrigin,
  type LineChoice,
} from '../../lib/application-forms/application-forms-api';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { ApiError } from '../../lib/auth/api-client';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  cfFormStyle,
  cfLineStyle,
  cfNextStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { rwTextLinkStyle } from '../renewal/renewal-work.styles';
import {
  Button,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  type ButtonSize,
  type ButtonVariant,
} from '../ui';
import { EntitySearch } from '../ui/EntitySearch';
import { applicationAddress, FILL_CODE, KIND_LABEL } from './words';

/** What is known already where the act is pressed. */
export interface ApplicationStart extends ApplicationOrigin {
  customer?: { id: string; legalName: string };
  kind?: ApplicationKind;
}

const lineIdOf = (line: LineChoice) =>
  line.insuranceLineId ?? line.officeInsuranceLineId ?? '';
const OPEN_ALREADY = 'APPLICATION_DRAFT_ALREADY_OPEN';
const numberOf = (err: ApiError): string => {
  const params = err.details?.params as Record<string, unknown> | undefined;
  return String(params?.['الرقم'] ?? '');
};

/** The act itself, wherever it stands: pressed, it asks for what is still unknown and opens the application. */
export function NewApplicationButton({
  start = {},
  labelKey = 'c1aNew',
  variant = 'secondary',
  size,
  testId = 'application-new',
}: {
  start?: ApplicationStart;
  labelKey?: TranslationKey;
  variant?: ButtonVariant;
  size?: ButtonSize;
  testId?: string;
}) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  if (!hasPermission(user, FILL_CODE)) return null;
  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={() => setOpen(true)}
        data-testid={testId}
      >
        {t(labelKey)}
      </Button>
      {open ? (
        <NewApplicationPanel
          start={start}
          heading={t(labelKey).replace(/^\+\s*/u, '')}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function NewApplicationPanel({
  start,
  heading,
  onClose,
}: {
  start: ApplicationStart;
  heading: string;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();
  const { policyId, renewalCaseId, endorsementId, opportunityId } = start;
  const fetcher = useCallback(
    () => getApplicationChoices({ policyId, renewalCaseId, endorsementId }),
    [policyId, renewalCaseId, endorsementId],
  );
  const {
    data: lines,
    failed,
    reload,
  } = useMoneyData(fetcher, 'c1aChoicesError');
  const act = useMoneyAct('c1aCreateFailed');
  const [customerId, setCustomerId] = useState(start.customer?.id ?? '');
  const [lineId, setLineId] = useState('');
  const [kind, setKind] = useState<ApplicationKind | ''>(start.kind ?? '');
  const [formId, setFormId] = useState('');
  /** The number of the one he has open already, as the api answered it. */
  const [twin, setTwin] = useState<string | null>(null);

  // One choice is no choice: it is made for him, and it still shows what was chosen.
  const line =
    lines?.find((l) => lineIdOf(l) === lineId) ??
    (lines?.length === 1 ? lines[0] : undefined);
  const forms = line?.kinds.find((k) => k.kind === kind)?.forms ?? [];
  const form =
    forms.find((f) => f.id === formId) ??
    (forms.length === 1 ? forms[0] : undefined);
  const noForm = line !== undefined && kind !== '' && forms.length === 0;

  const changed = (step: () => void) => {
    act.start();
    setTwin(null);
    step();
  };
  const create = (another: boolean) =>
    void act.run(async () => {
      if (!line || !form || kind === '') return;
      try {
        const made = await createFilledForm({
          customerId,
          ...(line.insuranceLineId
            ? { insuranceLineId: line.insuranceLineId }
            : {
                officeInsuranceLineId: line.officeInsuranceLineId ?? undefined,
              }),
          applicationKind: kind,
          formId: form.id,
          policyId,
          renewalCaseId,
          endorsementId,
          opportunityId,
          ...(another ? { another } : {}),
        });
        router.push(applicationAddress(made.id));
      } catch (err) {
        if (err instanceof ApiError && err.code === OPEN_ALREADY)
          setTwin(numberOf(err));
        throw err;
      }
    });
  const openTwin = () =>
    void act.run(async () => {
      const found = await listFilledForms({
        customerId,
        state: 'DRAFT',
        q: twin ?? '',
      });
      const row = found.items.find((i) => i.number === twin);
      if (row) router.push(applicationAddress(row.id));
    });

  return (
    <SidePanel
      open
      heading={heading}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={twin === null ? act.error : null}
      testId="application-new-panel"
    >
      {failed ? (
        <MoneyLoadFailed title={failed} onRetry={() => void reload()} />
      ) : lines === null ? (
        <SkeletonList rows={4} label={t('commonLoading')} />
      ) : (
        <Form
          labels={{
            customerId: t('c1aCustomer'),
            lineId: t('policiesLineLabel'),
            applicationKind: t('c1aColKind'),
            formId: t('c1aColForm'),
          }}
          style={cfFormStyle}
          onValidSubmit={() => create(false)}
        >
          {start.customer ? (
            <p style={cfLineStyle} data-testid="application-new-customer">
              {t('c1aCustomer')}
              {': '}
              <strong>
                <bdi>{start.customer.legalName}</bdi>
              </strong>
            </p>
          ) : (
            <EntitySearch
              kind="customer"
              name="customerId"
              label={t('c1aCustomer')}
              required
              value={customerId}
              onChange={(id) => changed(() => setCustomerId(id))}
            />
          )}
          {customerId === '' ? null : (
            <ChoiceField
              label={t('policiesLineLabel')}
              name="lineId"
              required
              value={line ? lineIdOf(line) : ''}
              onChange={(next) =>
                changed(() => {
                  setLineId(next);
                  setFormId('');
                })
              }
              options={lines.map((l) => ({
                value: lineIdOf(l),
                label: l.nameAr,
              }))}
              emptyLabel={t('c1aChoose')}
              testId="application-line"
            />
          )}
          {customerId === '' || !line ? null : (
            <ChoiceField
              label={t('c1aColKind')}
              name="applicationKind"
              required
              value={kind}
              onChange={(next) =>
                changed(() => {
                  setKind(next);
                  setFormId('');
                })
              }
              options={line.kinds.map((k) => ({
                value: k.kind,
                label: t(KIND_LABEL[k.kind]),
              }))}
              emptyLabel={t('c1aChoose')}
              testId="application-kind"
            />
          )}
          {customerId !== '' && noForm ? (
            <Note
              tone="warning"
              role="status"
              data-testid="application-no-form"
            >
              <span>
                {t('c1aNoForm', {
                  النوع: t(KIND_LABEL[kind]),
                  الفرع: line.nameAr,
                })}{' '}
                {hasPermission(user, 'office-form.manage') ? (
                  <Link href="/settings/forms" style={rwTextLinkStyle}>
                    {t('c1aNoFormLink')}
                  </Link>
                ) : (
                  t('c1aNoFormWho')
                )}
              </span>
            </Note>
          ) : null}
          {customerId === '' || forms.length === 0 ? null : (
            <ChoiceField
              label={t('c1aColForm')}
              name="formId"
              required
              value={form?.id ?? ''}
              onChange={(next) => changed(() => setFormId(next))}
              options={forms.map((f) => ({ value: f.id, label: f.name }))}
              emptyLabel={t('c1aChoose')}
              testId="application-form"
            />
          )}
          {form?.paperOnly && customerId !== '' ? (
            <p style={cfQuietStyle}>{t('c1aPaperOnly')}</p>
          ) : null}
          {twin === null ? (
            noForm ? null : (
              <PanelSubmit
                label={t('c1aCreate')}
                busy={act.busy}
                testId="application-create"
              />
            )
          ) : (
            <section
              style={cfNextStyle}
              role="alert"
              data-testid="application-open-already"
            >
              <p style={cfLineStyle}>
                {t('c1aDrDraftOpen', { الرقم: ltrIsolate(twin) })}
              </p>
              <div style={cfRowStyle}>
                <Button
                  variant="primary"
                  loading={act.busy}
                  onClick={openTwin}
                  data-testid="application-open-twin"
                >
                  {t('c1aOpenExisting', { الرقم: ltrIsolate(twin) })}
                </Button>
                <Button
                  variant="secondary"
                  loading={act.busy}
                  onClick={() => create(true)}
                  data-testid="application-make-another"
                >
                  {t('c1aMakeAnother')}
                </Button>
              </div>
              <p style={cfQuietStyle}>{t('c1aAnotherWhen')}</p>
            </section>
          )}
        </Form>
      )}
    </SidePanel>
  );
}
