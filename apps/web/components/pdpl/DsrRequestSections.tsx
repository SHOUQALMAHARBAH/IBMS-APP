'use client';

import { useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { savedPaperName } from '../../lib/documents/paper-file-name';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate, formatWholeDay } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  applyDsrExtension,
  closeDsr,
  openDsrAuthorityPaper,
  printDsrReply,
  recordDsrAnswer,
  recordDsrLegalAdvice,
  verifyDsrIdentity,
  type DsrChannel,
  type DsrHandling,
} from '../../lib/pdpl/dsr-api';
import {
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import {
  ChoiceField,
  NoteField,
  PanelSubmit,
  TextField,
  useAct,
} from '../employee/staff-form';
import { StoredFileButton } from '../module12/Module12bShared';
import {
  Button,
  Card,
  DateField,
  ErrorState,
  Form,
  KeyValue,
  Note,
} from '../ui';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';

// CLOSING STAGE 1 — PRIV-SOP-05: who asks and by what paper, the longer period, the answer, the close.

interface SectionProps {
  request: DsrHandling;
  canHandle: boolean;
  onSaved: () => Promise<void>;
}

/** How the office reached him, which is not how his request reached the office. */
const TOLD_BY = {
  IN_PERSON: 'c1pByHand',
  POST: 'c1pByPost',
  EMAIL: 'c1pByEmail',
  WEBSITE_FORM: 'dsrChannelWebsiteForm',
  TELEPHONE: 'c1pByPhone',
} satisfies Record<DsrChannel, TranslationKey>;
const IN_WRITING: readonly DsrChannel[] = ['POST', 'IN_PERSON', 'EMAIL'];

/** Step 2: what was looked at to know that he is who he says. */
export function DsrIdentityForm({
  id,
  onSaved,
}: {
  id: string;
  onSaved: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const act = useAct('drDsrActError');
  const [means, setMeans] = useState('');
  return (
    <Card>
      <Form
        labels={{ verificationMeans: t('c1pDsrIdentityHow') }}
        onValidSubmit={() =>
          void act.run(async () => {
            await verifyDsrIdentity(id, means.trim());
            await onSaved();
          })
        }
        style={cfStackStyle}
        data-testid="dsr-next-step"
      >
        <p style={cfLineStyle}>{t('drDsrVerifyFirst')}</p>
        {act.error ? <ErrorState title={act.error} /> : null}
        <TextField
          label={t('c1pDsrIdentityHow')}
          hint={t('c1pDsrIdentityHint')}
          name="verificationMeans"
          required
          maxLength={500}
          value={means}
          onChange={setMeans}
          testId="dsr-verification-means"
        />
        <PanelSubmit
          label={t('dsrVerifyIdentity')}
          busy={act.busy}
          testId="dsr-verify"
        />
      </Form>
    </Card>
  );
}

export function DsrWhoTab(props: SectionProps) {
  const { request } = props;
  const { t, language } = useLanguage();
  const { requester, verification } = request;
  return (
    <div style={cfStackStyle} data-testid="dsr-who">
      <Card>
        <KeyValue
          rows={[
            {
              term: t('c1pDsrWhoAsks'),
              value: t(ENUM_LABEL.DsrRequesterCapacity[requester.capacity]),
            },
            ...(requester.capacity === 'SELF'
              ? []
              : [
                  {
                    term: t('c1pDsrAskerName'),
                    value: <bdi>{requester.name ?? t('c1pNotRecorded')}</bdi>,
                  },
                  {
                    term: t('c1pDsrAuthorityPaper'),
                    value: requester.hasPaper ? (
                      <StoredFileButton
                        label={t('c1pDsrOpenPaper')}
                        fileName={savedPaperName(
                          t('c1pDsrAuthorityFile'),
                          request.recordNumber,
                        )}
                        fetchFile={() => openDsrAuthorityPaper(request.id)}
                        testId="dsr-authority-paper"
                      />
                    ) : (
                      t('c1pNotRecorded')
                    ),
                  },
                ]),
            {
              term: t('c1pDsrReferredOn'),
              value: request.referredToDpoAt
                ? formatDate(request.referredToDpoAt, language)
                : t('c1pNotRecorded'),
            },
            {
              term: t('c1pDsrIdentity'),
              value: verification ? (
                <span dir="auto">
                  {t('c1pDsrIdentityBy', {
                    الطريقة: verification.means ?? t('c1pNotRecorded'),
                    الاسم: verification.byName ?? t('commonNameNotResolved'),
                    التاريخ: formatDate(verification.at, language),
                  })}
                </span>
              ) : (
                t('c1pNotRecorded')
              ),
            },
          ]}
        />
      </Card>
      <PeriodCard {...props} />
      <AdviceCard {...props} />
    </div>
  );
}

/** Exception 1: the one extension, for a copy of his data, once he was told in writing. */
function PeriodCard({ request, canHandle, onSaved }: SectionProps) {
  const { t, language } = useLanguage();
  const act = useAct('drDsrActError');
  const [reason, setReason] = useState('');
  const [toldOn, setToldOn] = useState('');
  const [toldBy, setToldBy] = useState<DsrChannel | ''>('');
  const { extension } = request;
  const mayExtend =
    canHandle &&
    request.type === 'ACCESS' &&
    request.status === 'IN_PROGRESS' &&
    extension === null;
  return (
    <Card data-testid="dsr-period">
      <div style={cfStackStyle}>
        <h2 style={cfHeadingStyle}>{t('c1pDsrPeriod')}</h2>
        <p style={cfLineStyle}>
          {`${t('drDsrDue')}: ${formatDate(request.slaDueAt, language)}`}
        </p>
        {extension ? (
          <>
            <p style={cfLineStyle} dir="auto">
              {t('c1pDsrExtended', {
                التاريخ: formatDate(extension.appliedAt, language),
                السبب: extension.reason ?? t('c1pNotRecorded'),
              })}
            </p>
            {extension.noticeSentOn && extension.noticeChannel ? (
              <p style={cfLineStyle} data-testid="dsr-extension-told">
                {t('c1pDsrExtendedTold', {
                  التاريخ: formatWholeDay(extension.noticeSentOn, language),
                  الطريقة: t(TOLD_BY[extension.noticeChannel]),
                })}
              </p>
            ) : null}
          </>
        ) : null}
        {mayExtend ? (
          <Form
            labels={{
              reason: t('c1pDsrExtendWhy'),
              noticeSentOn: t('c1pDsrToldOn'),
              noticeChannel: t('c1pDsrToldBy'),
            }}
            onValidSubmit={() =>
              void act.run(async () => {
                if (toldBy === '') return;
                await applyDsrExtension(request.id, {
                  reason: reason.trim(),
                  noticeSentOn: toldOn,
                  noticeChannel: toldBy,
                });
                await onSaved();
              })
            }
            style={cfStackStyle}
            data-testid="dsr-extension-form"
          >
            <p style={cfQuietStyle}>{t('c1pDsrExtendWhat')}</p>
            {act.error ? <ErrorState title={act.error} /> : null}
            <NoteField
              label={t('c1pDsrExtendWhy')}
              name="reason"
              required
              value={reason}
              onChange={setReason}
              testId="dsr-extension-reason"
            />
            <DateField
              label={t('c1pDsrToldOn')}
              name="noticeSentOn"
              required
              notFuture
              value={toldOn}
              onChange={setToldOn}
              testId="dsr-extension-told-on"
            />
            <ToldByField
              label={t('c1pDsrToldBy')}
              name="noticeChannel"
              value={toldBy}
              onChange={setToldBy}
              testId="dsr-extension-told-by"
            />
            <PanelSubmit
              label={t('c1pDsrExtend')}
              busy={act.busy}
              testId="dsr-extension-save"
            />
          </Form>
        ) : null}
      </div>
    </Card>
  );
}

/** Exception 2: what may not be erased because a law keeps it. */
function AdviceCard({ request, canHandle, onSaved }: SectionProps) {
  const { t } = useLanguage();
  const act = useAct('drDsrActError');
  const [note, setNote] = useState(request.legalAdviceNote ?? '');
  const open = canHandle && request.status !== 'CLOSED';
  if (!open && request.legalAdviceNote === null) return null;
  return (
    <Card data-testid="dsr-advice">
      <div style={cfStackStyle}>
        <h2 style={cfHeadingStyle}>{t('c1pDsrAdvice')}</h2>
        {request.legalAdviceNote ? (
          <p style={cfLineStyle} dir="auto" data-testid="dsr-advice-kept">
            {request.legalAdviceNote}
          </p>
        ) : null}
        {open ? (
          <Form
            labels={{ legalAdviceNote: t('c1pDsrAdviceLabel') }}
            onValidSubmit={() =>
              void act.run(async () => {
                await recordDsrLegalAdvice(request.id, note.trim());
                await onSaved();
              })
            }
            style={cfStackStyle}
          >
            <p style={cfQuietStyle}>{t('c1pDsrAdviceWhat')}</p>
            {act.error ? <ErrorState title={act.error} /> : null}
            <NoteField
              label={t('c1pDsrAdviceLabel')}
              name="legalAdviceNote"
              required
              minLength={10}
              value={note}
              onChange={setNote}
              testId="dsr-advice-note"
            />
            <PanelSubmit
              label={t('c1pDsrAdviceSave')}
              busy={act.busy}
              testId="dsr-advice-save"
            />
          </Form>
        ) : null}
      </div>
    </Card>
  );
}

/** Steps 8 to 10: the letter, the day and the way he was answered, and the close. */
export function DsrReplyTab(props: SectionProps) {
  const { request } = props;
  const { t } = useLanguage();
  if (request.outcomes.length === 0) {
    return (
      <Note tone="info" data-testid="dsr-reply-first">
        {t('c1pDsrReplyFirst')}
      </Note>
    );
  }
  return (
    <div style={cfStackStyle} data-testid="dsr-reply">
      <Card>
        <div style={cfStackStyle}>
          <h2 style={cfHeadingStyle}>{t('c1pDsrReplyLetter')}</h2>
          <p style={cfQuietStyle}>{t('c1pDsrReplyWhat')}</p>
          <div>
            <StoredFileButton
              label={t('c1pDsrReplyDownload')}
              fileName={savedPaperName(
                t('c1pDsrReplyFile'),
                request.recordNumber,
              )}
              fetchFile={() => printDsrReply(request.id)}
              testId="dsr-reply-download"
            />
          </div>
        </div>
      </Card>
      <AnsweredCard {...props} />
      <CloseCard {...props} />
    </div>
  );
}

function AnsweredCard({ request, canHandle, onSaved }: SectionProps) {
  const { t, language } = useLanguage();
  const act = useAct('drDsrActError');
  const [on, setOn] = useState('');
  const [by, setBy] = useState<DsrChannel | ''>('');
  const { answer } = request;
  return (
    <Card data-testid="dsr-answered">
      <div style={cfStackStyle}>
        <h2 style={cfHeadingStyle}>{t('c1pDsrAnswered')}</h2>
        {answer ? (
          <p style={cfLineStyle} dir="auto" data-testid="dsr-answer-line">
            {t('c1pDsrAnswerLine', {
              التاريخ: formatWholeDay(answer.answeredOn, language),
              الطريقة: answer.channel
                ? t(TOLD_BY[answer.channel])
                : t('c1pNotRecorded'),
              الاسم: answer.byName ?? t('commonNameNotResolved'),
            })}
          </p>
        ) : !canHandle || request.status === 'CLOSED' ? (
          <p style={cfQuietStyle}>{t('c1pNotRecorded')}</p>
        ) : (
          <Form
            labels={{
              answeredOn: t('c1pDsrAnsweredOn'),
              answeredChannel: t('c1pDsrAnsweredBy'),
            }}
            onValidSubmit={() =>
              void act.run(async () => {
                if (by === '') return;
                await recordDsrAnswer(request.id, {
                  answeredOn: on,
                  answeredChannel: by,
                });
                await onSaved();
              })
            }
            style={cfStackStyle}
            data-testid="dsr-answer-form"
          >
            {act.error ? <ErrorState title={act.error} /> : null}
            <DateField
              label={t('c1pDsrAnsweredOn')}
              name="answeredOn"
              required
              notFuture
              value={on}
              onChange={setOn}
              testId="dsr-answered-on"
            />
            <ToldByField
              label={t('c1pDsrAnsweredBy')}
              name="answeredChannel"
              byPhoneToo
              value={by}
              onChange={setBy}
              testId="dsr-answered-by"
            />
            <PanelSubmit
              label={t('c1pDsrAnswerSave')}
              busy={act.busy}
              testId="dsr-answer-save"
            />
          </Form>
        )}
      </div>
    </Card>
  );
}

function CloseCard({ request, onSaved }: SectionProps) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const act = useAct('drDsrActError');
  const [declaration, setDeclaration] = useState('');
  if (!user) return null;
  const combined = needsCombinedDutyDeclaration({
    mode: user.dutySegregationMode,
    makerUserId: request.processedByUserId,
    currentUserId: user.id,
    alreadyDecided: request.closedByUserId !== null,
  });
  const isMaker = request.processedByUserId === user.id;
  const waits =
    request.answer === null
      ? 'c1pDsrCloseNext'
      : !hasPermission(user, 'dsr.close')
        ? 'c1pDsrNoClose'
        : isMaker && !combined
          ? 'c1pDsrOtherCloses'
          : null;
  return (
    <Card data-testid="dsr-closing">
      <div style={cfStackStyle}>
        <h2 style={cfHeadingStyle}>{t('c1pDsrClosing')}</h2>
        {request.closedAt ? (
          <>
            <p style={cfLineStyle} dir="auto" data-testid="dsr-closed-by">
              {t('c1pDsrClosedBy', {
                الاسم: request.closedByName ?? t('commonNameNotResolved'),
                التاريخ: formatDate(request.closedAt, language),
              })}
            </p>
            {request.combinedDutyAct ? (
              <CombinedDutyOnRecord
                act={request.combinedDutyAct}
                testId={`combined-duty-dsr-${request.id}`}
              />
            ) : null}
          </>
        ) : waits ? (
          <p style={cfLineStyle} data-testid="dsr-close-waits">
            {t(waits)}
          </p>
        ) : (
          <>
            {act.error ? <ErrorState title={act.error} /> : null}
            {combined ? (
              <CombinedDutyReasonField
                id={request.id}
                value={declaration}
                onChange={setDeclaration}
              />
            ) : null}
            <div>
              <Button
                variant="primary"
                loading={act.busy}
                disabled={combined && combinedDutyTooShort(declaration)}
                onClick={() =>
                  void act.run(async () => {
                    await closeDsr(
                      request.id,
                      combined ? declaration.trim() : undefined,
                    );
                    await onSaved();
                  })
                }
                data-testid="dsr-close"
              >
                {t('c1pDsrClose')}
              </Button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

function ToldByField({
  byPhoneToo = false,
  ...field
}: {
  label: string;
  name: string;
  /** The law asks for writing only where the period is extended. */
  byPhoneToo?: boolean;
  value: DsrChannel | '';
  onChange: (next: DsrChannel | '') => void;
  testId: string;
}) {
  const { t } = useLanguage();
  const ways = byPhoneToo ? [...IN_WRITING, 'TELEPHONE' as const] : IN_WRITING;
  return (
    <ChoiceField
      {...field}
      required
      options={ways.map((value) => ({ value, label: t(TOLD_BY[value]) }))}
      emptyLabel={t('c1pChoose')}
    />
  );
}

/** «سامر … — عميل رقم 50», or whoever he is when he is nobody's customer. */
export function DsrSubject({ request }: { request: DsrHandling }) {
  const { t } = useLanguage();
  const { customer, otherSubject } = request;
  if (otherSubject) {
    return (
      <>
        <bdi>{otherSubject.name}</bdi>
        {' — '}
        {t(ENUM_LABEL.DsrOtherSubjectKind[otherSubject.kind])}
      </>
    );
  }
  if (!customer) {
    return (
      <>
        <bdi>{request.insuredPersonName ?? t('commonNameNotResolved')}</bdi>
        {' — '}
        {t('drDsrInsured')}
      </>
    );
  }
  const number = t('drDsrCustomerNumber', {
    الرقم: ltrIsolate(String(customer.customerNumber)),
  });
  return customer.erased ? (
    `${number} — ${t('drDsrCustomerErased')}`
  ) : (
    <>
      <bdi>{customer.legalName}</bdi>
      {` — ${number}`}
    </>
  );
}
