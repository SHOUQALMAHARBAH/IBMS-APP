'use client';

import { LtrOr } from '../ui/Ltr';
import { useState } from 'react';
import { formatDate, formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  companyOpenApplication,
  companyRespondToApplication,
  type CompanyGateDetail,
} from '../../lib/gate/gate-api';
import {
  Button,
  EmptyState,
  Field,
  Form,
  KeyValue,
  Note,
  SidePanel,
  TextArea,
} from '../ui';
import {
  cgCardStyle,
  cgListStyle,
  cgPanelFormStyle,
  cgQuietStyle,
  cgRowStyle,
  cgStackStyle,
  cgVerbatimStyle,
} from './company-gate.styles';
import { GATE_REASON_MIN_LENGTH, useGateAct } from './use-gate-act';

/**
 * 🔴 MODULE 19 ITEM 17 — «The formal application reaches the chosen company through the portal,
 * and opening it there records the date of receipt that starts the 14 working days. A written
 * refusal in the portal is a written refusal.»
 *
 * ⚠️ SO «فتح طلب التأمين» IS AN ACT WITH A LEGAL CONSEQUENCE, and the button says so beside
 * itself rather than behind it: the receipt date is the clock's start under قانون عقود التأمين
 * رقم (11) لسنة 2026, art. 4/ب, and the office's own record follows from this click.
 *
 * ⛔ The acceptance and the refusal exist only AFTER the opening — the api refuses an answer to
 * an application nobody received (`GATE_APPLICATION_NOT_OPENED`) — and only for a holder of
 * `gate.application.handle`. A refusal is written: ten characters at least, and it reaches the
 * office as the company's written refusal.
 */
export function CompanyApplicationPane({
  detail,
  canHandle,
  onChanged,
}: {
  detail: CompanyGateDetail;
  canHandle: boolean;
  onChanged: (next: CompanyGateDetail) => void;
}) {
  const { t, language } = useLanguage();
  const act = useGateAct(onChanged);
  const [refusing, setRefusing] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const applications = detail?.applications ?? [];

  async function refuse() {
    if (refusing === null) return;
    const ok = await act.run('m19CoApError', () =>
      companyRespondToApplication(refusing, {
        kind: 'REFUSED',
        note: reason.trim(),
      }),
    );
    if (ok) setRefusing(null);
  }

  if (applications.length === 0) {
    return (
      <section data-testid="company-gate-application">
        <EmptyState title={t('m19CoApNone')} />
      </section>
    );
  }

  return (
    <section style={cgStackStyle} data-testid="company-gate-application">
      {refusing === null && act.error ? (
        <Note tone="warning" role="alert">
          {act.error}
        </Note>
      ) : null}
      {applications.map((application) => {
        const openedAt = application?.openedAt ?? null;
        const responses = application?.responses ?? [];
        return (
          <article
            key={application.id}
            style={cgCardStyle}
            data-gate-application={application.id}
            data-gate-application-opened={openedAt === null ? 'false' : 'true'}
          >
            <KeyValue
              rows={[
                {
                  term: t('m19CoApReference'),
                  value: (
                    <LtrOr
                      value={application?.applicationReference}
                      fallback={t('commonEmptyField')}
                    />
                  ),
                },
                {
                  term: t('m19CoApSent'),
                  value: formatDateTime(application.sentAt, language),
                },
                ...(application.requestedStart && application.requestedEnd
                  ? [
                      {
                        term: t('m19CiRequestedPeriod'),
                        value: (
                          <bdi>
                            {t('m19CiPeriodValue', {
                              من: formatDate(
                                application.requestedStart,
                                language,
                              ),
                              إلى: formatDate(
                                application.requestedEnd,
                                language,
                              ),
                            })}
                          </bdi>
                        ),
                      },
                    ]
                  : []),
                {
                  term: t('m19CoApOpened'),
                  value:
                    openedAt === null ? (
                      t('m19CoApNotOpened')
                    ) : (
                      <bdi>
                        {t('m19CoPrApprovedLine', {
                          الاسم:
                            application?.openedByName ?? t('commonEmptyField'),
                          الوقت: formatDateTime(openedAt, language),
                        })}
                      </bdi>
                    ),
                },
              ]}
            />
            {canHandle && openedAt === null ? (
              <>
                <div>
                  <Button
                    variant="primary"
                    disabled={act.busy}
                    onClick={() =>
                      void act.run('m19CoApError', () =>
                        companyOpenApplication(application.id),
                      )
                    }
                    data-testid={`company-gate-application-open-${application.id}`}
                  >
                    {t('m19CoApOpen')}
                  </Button>
                </div>
                <p style={cgQuietStyle}>{t('m19CoApOpenHint')}</p>
              </>
            ) : null}
            {canHandle && openedAt !== null ? (
              <div style={cgRowStyle}>
                <Button
                  variant="primary"
                  disabled={act.busy}
                  onClick={() =>
                    void act.run('m19CoApError', () =>
                      companyRespondToApplication(application.id, {
                        kind: 'ACCEPTED',
                      }),
                    )
                  }
                  data-testid={`company-gate-application-accept-${application.id}`}
                >
                  {t('m19CoApAccept')}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    act.clearError();
                    setReason('');
                    setRefusing(application.id);
                  }}
                  data-testid={`company-gate-application-refuse-${application.id}`}
                >
                  {t('m19CoApRefuse')}
                </Button>
              </div>
            ) : null}
            {responses.length > 0 ? (
              <>
                <strong>{t('m19CoApResponses')}</strong>
                <ul
                  style={cgListStyle}
                  data-testid={`company-gate-application-responses-${application.id}`}
                >
                  {responses.map((response) => (
                    <li key={response.id} data-response-kind={response.kind}>
                      <bdi>
                        {t('m19CoApRespLine', {
                          النوع: t(
                            response.kind === 'ACCEPTED'
                              ? 'm19CoApRespAccepted'
                              : 'm19CoApRespRefused',
                          ),
                          الاسم:
                            response?.respondedByName ?? t('commonEmptyField'),
                          الوقت: formatDateTime(response.respondedAt, language),
                        })}
                      </bdi>
                      {(response?.note ?? null) !== null ? (
                        <p style={cgVerbatimStyle}>
                          <bdi>
                            {t('m19CoApRespReason', {
                              السبب: response.note ?? '',
                            })}
                          </bdi>
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </article>
        );
      })}

      <SidePanel
        open={refusing !== null}
        heading={t('m19CoApRefuse')}
        closeLabel={t('commonClose')}
        onClose={() => setRefusing(null)}
        testId="company-gate-refuse-panel"
      >
        <Form
          labels={{ refusalReason: t('m19CoApRefuseReason') }}
          onValidSubmit={() => void refuse()}
          style={cgPanelFormStyle}
          data-testid="company-gate-refuse-form"
        >
          <Field
            label={t('m19CoApRefuseReason')}
            name="refusalReason"
            hint={t('m19CoApRefuseHint')}
            required
          >
            {(fp) => (
              <TextArea
                {...fp}
                name="refusalReason"
                rows={4}
                required
                minLength={GATE_REASON_MIN_LENGTH}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            )}
          </Field>
          {act.error ? (
            <Note tone="warning" role="alert">
              {act.error}
            </Note>
          ) : null}
          <div>
            <Button type="submit" variant="primary" disabled={act.busy}>
              {t('m19CoApRefuseConfirm')}
            </Button>
          </div>
        </Form>
      </SidePanel>
    </section>
  );
}
