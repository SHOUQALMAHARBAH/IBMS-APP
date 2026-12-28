'use client';

import {
  Fragment,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { hasAnyPermission, hasPermission } from '../../lib/auth/permissions';
import { ApiError } from '../../lib/auth/api-client';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate, formatNumber } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  downloadFitnessPaper,
  getEmployeeFitness,
  type EmployeeFitness,
  type EntryPaper,
  type EntryStamp,
  type FitnessExam,
  type FitnessExperience,
  type FitnessGap,
  type FitnessQualification,
} from '../../lib/staff/employee-fitness-api';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Note,
  SkeletonList,
} from '../ui';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import {
  m12bHeadStyle,
  m12bNameStyle,
  m12bWithdrawnTitleStyle,
} from '../module12/module12b.styles';
import { StoredFileButton } from '../module12/Module12bShared';
import { FitnessLadder } from './FitnessLadder';
import {
  AddPaperPanel,
  DeclarationPanel,
  ExamPanel,
  ExperiencePanel,
  QualificationPanel,
  StandingPanel,
  WithdrawPanel,
  type AddPaperTarget,
  type WithdrawTarget,
} from './FitnessPanels';
import {
  CAPACITY_WORD,
  CERTIFICATE_EXPIRY_WORD,
  EXPERIENCE_WORD,
  EXPIRY_TONE,
  GAP,
  GROUND_WORD,
  LEVEL_WORD,
  OUTCOME_WORD,
  type GapAct,
} from './fitness-words';
import {
  sfGapRowStyle,
  sfSectionHeadStyle,
  sfWarningTextStyle,
} from './staff-file.styles';

/*
 * MODULE 16 items 2–5 and 7 — «الأهلية», an employee's regulated file.
 *
 * WHAT IS MISSING COMES FIRST, in plain words with the act beside each line, because that is
 * the question the reader opened the tab with. ⛔ There is no verdict on this screen: it shows
 * what is recorded beside what the article asks, and says the Central Bank approves.
 */

type OpenPanel =
  | 'STANDING'
  | 'QUALIFICATION'
  | 'EXPERIENCE'
  | 'EXAM'
  | 'DECLARATION'
  | WithdrawTarget
  | AddPaperTarget
  | null;

export function FitnessTab({
  employeeId,
  onOpenApproval,
}: {
  employeeId: string;
  onOpenApproval: () => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const canRead = hasPermission(user, 'employee.fitness.read');
  const canManage = hasPermission(user, 'employee.fitness.manage');
  const canTraining = hasAnyPermission(user, [
    'training.read',
    'training.record',
  ]);

  const [view, setView] = useState<EmployeeFitness | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<OpenPanel>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setView(await getEmployeeFitness(employeeId));
      setLoadError(null);
    } catch (err) {
      setView(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'm16eFitRefusalAct', 'employee.fitness.read')
          : actionErrorText(err, t, 'm16eFitLoadError'),
      );
    }
  }, [employeeId, t]);

  useEffect(() => {
    if (!canRead) return;
    void (async () => {
      await load();
    })();
  }, [canRead, load]);

  if (!canRead) {
    return (
      <ErrorState
        title={permissionRefusal(
          t,
          'm16eFitRefusalAct',
          'employee.fitness.read',
        )}
        data-testid="fitness-refused"
      />
    );
  }
  if (loadError) {
    return <ErrorState title={loadError} data-testid="fitness-error" />;
  }
  if (view === null) {
    return <SkeletonList rows={5} label={t('commonLoading')} />;
  }

  const manage = canManage && !view.left;
  const day = (iso: string) => formatDate(iso, language);
  const who = (name: string | null) => name ?? t('m16ePersonGone');
  const answer = (value: boolean | null) =>
    value === null ? t('m16eNotRecorded') : t(value ? 'm16eYes' : 'm16eNo');

  function open(next: OpenPanel) {
    setMessage(null);
    setPanel(next);
  }

  const act = (which: Exclude<OpenPanel, null>, key: TranslationKey) =>
    manage ? (
      <Button
        variant="secondary"
        size="sm"
        onClick={() => open(which)}
        data-testid={`fitness-open-${String(which).toLowerCase()}`}
      >
        {t(key)}
      </Button>
    ) : null;

  function paper(
    documentId: string | null,
    trail: EntryPaper[] | undefined,
    label: string,
    testId: string,
  ) {
    if (documentId === null) return null;
    const ids = trail?.length ? trail.map((p) => p.documentId) : [documentId];
    return ids.map((id, at) => {
      const name =
        ids.length === 1
          ? label
          : t('m11sPaperNumbered', { الورقة: label, الرقم: String(at + 1) });
      return (
        <StoredFileButton
          key={id}
          label={name}
          fileName={name}
          fetchFile={() => downloadFitnessPaper(employeeId, id)}
          testId={at === 0 ? testId : `${testId}-${String(at + 1)}`}
        />
      );
    });
  }

  /** Who added a paper after the entry was saved, and when. The ones saved with it are its stamp's. */
  function latePapers(
    recordedAt: string,
    lists: (readonly [label: string, trail: EntryPaper[] | undefined])[],
  ) {
    return lists.flatMap(([label, trail]) =>
      (trail ?? [])
        .map((p, at) => ({ ...p, at }))
        .filter((p) => p.addedAt > recordedAt)
        .map((p) => (
          <p key={p.documentId} style={cfQuietStyle} data-late-paper="">
            {t('m11sPaperAddedLine', {
              الورقة:
                (trail ?? []).length === 1
                  ? label
                  : t('m11sPaperNumbered', {
                      الورقة: label,
                      الرقم: String(p.at + 1),
                    }),
              الاسم: who(p.addedByName),
              التاريخ: day(p.addedAt),
            })}
          </p>
        )),
    );
  }

  function addPaperButton(
    addPaperTo: AddPaperTarget['addPaperTo'],
    id: string,
    name: string,
  ) {
    return manage ? (
      <Button
        variant="secondary"
        size="sm"
        onClick={() => open({ addPaperTo, id, name })}
        data-testid={`fitness-add-paper-${id}`}
      >
        {t('m11sPaperAdd')}
      </Button>
    ) : null;
  }

  function stampLines(row: EntryStamp) {
    return (
      <>
        <p style={cfQuietStyle}>
          {t('m16eRecordedBy', {
            الاسم: who(row.recordedByName),
            التاريخ: day(row.recordedAt),
          })}
        </p>
        {row.withdrawn ? (
          <p style={cfQuietStyle} dir="auto" data-entry-withdrawal="">
            {t('m16eWithdrawnLine', {
              الاسم: who(row.withdrawn.byName),
              التاريخ: day(row.withdrawn.at),
              السبب: row.withdrawn.reason,
            })}
          </p>
        ) : null}
      </>
    );
  }

  function entry(
    row: EntryStamp & { id: string },
    target: WithdrawTarget,
    badge: ReactNode,
    lines: ReactNode,
    papers: ReactNode,
  ) {
    const withdrawn = row.withdrawn !== null;
    return (
      <li
        key={row.id}
        style={cfCardStyle}
        data-entry={row.id}
        data-withdrawn={withdrawn ? 'true' : 'false'}
      >
        <div style={m12bHeadStyle}>
          <h4 style={withdrawn ? m12bWithdrawnTitleStyle : m12bNameStyle}>
            <bdi>{target.name}</bdi>
          </h4>
          {withdrawn ? (
            <Badge tone="danger">{t('m16eWithdrawn')}</Badge>
          ) : (
            badge
          )}
        </div>
        {lines}
        {stampLines(row)}
        <div style={cfRowStyle}>
          {papers}
          {withdrawn ? null : addPaperButton(target.kind, row.id, target.name)}
          {manage && !withdrawn ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => open(target)}
              data-testid={`fitness-withdraw-${row.id}`}
            >
              {t('m16eWithdraw')}
            </Button>
          ) : null}
        </div>
      </li>
    );
  }

  function qualificationCard(row: FitnessQualification) {
    const issued =
      row.awardedOn === null
        ? row.issuer
        : t('m16eQualIssuedLine', {
            الجهة: row.issuer,
            التاريخ: day(row.awardedOn),
          });
    return entry(
      row,
      { kind: 'QUALIFICATION', id: row.id, name: row.subject },
      <Badge tone="brand">{t(LEVEL_WORD[row.level])}</Badge>,
      <>
        <p style={cfLineStyle} dir="auto">
          {issued}
        </p>
        {row.expiresOn === null ? null : (
          <div>
            <Badge
              tone={EXPIRY_TONE[row.expiry]}
              data-certificate-expiry={row.expiry}
            >
              {t(CERTIFICATE_EXPIRY_WORD[row.expiry], {
                التاريخ: day(row.expiresOn),
              })}
            </Badge>
          </div>
        )}
        {row.servesSpecialLines ? (
          <p style={cfQuietStyle}>{t('m16eQualSpecial')}</p>
        ) : null}
        {latePapers(row.recordedAt, [[t('m16eQualPaper'), row.papers]])}
      </>,
      paper(
        row.documentId,
        row.papers,
        t('m16eQualPaper'),
        `qualification-file-${row.id}`,
      ),
    );
  }

  function experienceCard(row: FitnessExperience) {
    const papers = [
      [
        'm16eExpLetter',
        row.certifiedLetterDocumentId,
        'letter',
        row.certifiedLetterPapers,
      ],
      [
        'm16eExpJobDescription',
        row.jobDescriptionDocumentId,
        'description',
        row.jobDescriptionPapers,
      ],
      [
        'm16eExpSocialSecurity',
        row.socialSecurityDocumentId,
        'social',
        row.socialSecurityPapers,
      ],
    ] as const;
    return entry(
      row,
      { kind: 'EXPERIENCE', id: row.id, name: row.employerName },
      <Badge tone="brand">
        {t(ENUM_LABEL.InsuranceLineCategory[row.category])}
      </Badge>,
      <>
        <p style={cfLineStyle}>{t(EXPERIENCE_WORD[row.kind])}</p>
        <p style={cfLineStyle}>
          {row.endsOn === null
            ? t('m16eExpRangeOpen', { من: day(row.startsOn) })
            : t('m16eExpRange', {
                من: day(row.startsOn),
                إلى: day(row.endsOn),
              })}
        </p>
        {row.linesNote ? (
          <p style={cfQuietStyle} dir="auto">
            {row.linesNote}
          </p>
        ) : null}
        {row.withdrawn === null
          ? papers
              .filter(([, id]) => id === null)
              .map(([key]) => (
                <p key={key} style={sfWarningTextStyle}>
                  {t('m16eExpPaperMissing', { الورقة: t(key) })}
                </p>
              ))
          : null}
        {latePapers(
          row.recordedAt,
          papers.map(([key, , , trail]) => [t(key), trail] as const),
        )}
      </>,
      <>
        {papers.map(([key, id, slug, trail]) => (
          <Fragment key={key}>
            {paper(id, trail, t(key), `experience-${slug}-${row.id}`)}
          </Fragment>
        ))}
      </>,
    );
  }

  function examCard(row: FitnessExam) {
    const examPaper = t(
      row.outcome === 'EXEMPT' ? 'm16eExamPaper' : 'm11sExamPaper',
    );
    return entry(
      row,
      { kind: 'EXAM', id: row.id, name: t(OUTCOME_WORD[row.outcome]) },
      null,
      <>
        <p style={cfLineStyle}>{day(row.happenedOn)}</p>
        {row.applicationOn === null ? null : (
          <p style={cfQuietStyle}>
            {t('m16eExamAppliedLine', { التاريخ: day(row.applicationOn) })}
          </p>
        )}
        {row.exemptionGround === null ? null : (
          <p style={cfLineStyle}>{t(GROUND_WORD[row.exemptionGround])}</p>
        )}
        {row.note ? (
          <p style={cfQuietStyle} dir="auto">
            {row.note}
          </p>
        ) : null}
        {latePapers(row.recordedAt, [[examPaper, row.papers]])}
      </>,
      paper(row.documentId, row.papers, examPaper, `exam-file-${row.id}`),
    );
  }

  function gapAct(gap: FitnessGap, which: GapAct) {
    if (which === null || which === 'PAPER') return null;
    if (which === 'TRAINING') {
      return canTraining ? (
        <Link href="/training">{t('m16eGapOpenTraining')}</Link>
      ) : null;
    }
    if (which === 'APPROVAL') {
      return (
        <Button
          variant="secondary"
          size="sm"
          onClick={onOpenApproval}
          data-testid="gap-act-APPROVAL"
        >
          {t('m16eGapOpenApproval')}
        </Button>
      );
    }
    if (!manage) return null;
    const key: Record<typeof which, TranslationKey> = {
      STANDING: 'm16eStandingOpen',
      QUALIFICATION: 'm16eGapAddQualification',
      EXPERIENCE: 'm16eGapAddExperience',
      EXAM: 'm16eGapAddExam',
      DECLARATION: 'm16eDecNew',
    };
    return (
      <Button
        variant="secondary"
        size="sm"
        onClick={() => open(which)}
        data-testid={`gap-act-${gap}`}
      >
        {t(key[which], { السنة: view!.declaration.year })}
      </Button>
    );
  }

  const paperGap = view.gaps.some((gap) => GAP[gap].act === 'PAPER');
  const exam = view.exam;
  const examLine =
    exam === null
      ? null
      : exam.state === 'PASSED' && exam.on
        ? t('m16eExamStatePassed', { التاريخ: day(exam.on) })
        : exam.state === 'EXEMPT' && exam.on
          ? t('m16eExamStateExempt', { التاريخ: day(exam.on) })
          : exam.state === 'MAY_SIT_AGAIN' && exam.until
            ? t('m16eExamStateAgain', {
                التاريخ: day(exam.until),
                المرات: formatNumber(exam.retakesLeft ?? 0, language),
              })
            : exam.state === 'MUST_WAIT' && exam.from
              ? t('m16eExamStateWait', { التاريخ: day(exam.from) })
              : t('m16eExamStateNone');

  function done(next: EmployeeFitness, key: TranslationKey) {
    setView(next);
    setPanel(null);
    setMessage(t(key));
  }
  const panelProps = {
    view,
    onClose: () => setPanel(null),
    onDone: (next: EmployeeFitness) => done(next, 'm16eSaved'),
  };

  return (
    <div style={cfStackStyle} data-testid="employee-fitness">
      {message ? (
        <Note tone="info" role="status" data-testid="fitness-message">
          {message}
        </Note>
      ) : null}
      <Note tone="info" data-testid="fitness-no-verdict">
        {t(view.left ? 'm16eFitLeft' : 'm16eFitNoVerdict')}
      </Note>

      {view.gaps.length === 0 ? (
        <EmptyState
          title={t('m16eGapsNone')}
          description={t('m16eGapsNoneDetail')}
          data-testid="fitness-no-gaps"
        />
      ) : (
        <section style={cfCardStyle} data-testid="fitness-gaps">
          <h3 style={cfHeadingStyle}>
            {t('m16eGapsHeading', { العدد: view.gaps.length })}
          </h3>
          <ul style={cfListStyle}>
            {view.gaps.map((gap) => (
              <li key={gap} style={sfGapRowStyle} data-gap={gap}>
                <span>{t(GAP[gap].word)}</span>
                {gapAct(gap, GAP[gap].act)}
              </li>
            ))}
          </ul>
          {paperGap && manage ? (
            <p style={cfQuietStyle}>{t('m16eGapPaperNext')}</p>
          ) : null}
        </section>
      )}

      <section style={cfCardStyle} data-testid="fitness-standing">
        <div style={sfSectionHeadStyle}>
          <h3 style={cfHeadingStyle}>{t('m16eStandingHeading')}</h3>
          {act('STANDING', 'm16eStandingEdit')}
        </div>
        <div style={cfTightStackStyle}>
          <p style={cfLineStyle} data-capacity={view.capacity ?? ''}>
            {t('m16eCapacity')}
            {': '}
            <strong>
              {view.capacity === null
                ? t('m16eNotRecorded')
                : t(CAPACITY_WORD[view.capacity])}
            </strong>
          </p>
          <p style={cfLineStyle}>
            {t('m16eResides')}
            {': '}
            <strong>{answer(view.residence.residesInJordan)}</strong>
          </p>
          <p style={cfLineStyle}>
            {t('m16eFullTime')}
            {': '}
            <strong>{answer(view.residence.worksFullTime)}</strong>
          </p>
          {view.residence.recordedAt === null ? null : (
            <p style={cfQuietStyle}>
              {t('m16eResidenceBy', {
                الاسم: who(view.residence.recordedByName),
                التاريخ: day(view.residence.recordedAt),
              })}
            </p>
          )}
        </div>
      </section>

      <section style={cfStackStyle}>
        {view.ladder === null ? (
          <Note tone="info" data-testid="fitness-no-ladder">
            {t(
              view.capacity === null ? 'm16eLadderNone' : 'm16eLadderNotAsked',
            )}
          </Note>
        ) : (
          <>
            <h3 style={cfHeadingStyle}>
              {t('m16eLadderHeading', { المادة: view.ladder.article })}
            </h3>
            <FitnessLadder ladder={view.ladder} />
          </>
        )}
      </section>

      <section style={cfStackStyle} data-testid="fitness-qualifications">
        <div style={sfSectionHeadStyle}>
          <h3 style={cfHeadingStyle}>
            {t('m16eQualHeading', { العدد: view.qualifications.length })}
          </h3>
          {act('QUALIFICATION', 'm16eQualNew')}
        </div>
        {view.qualifications.length === 0 ? (
          <p style={cfQuietStyle}>{t('m16eQualNone')}</p>
        ) : (
          <ul style={cfListStyle}>
            {view.qualifications.map(qualificationCard)}
          </ul>
        )}
      </section>

      <section style={cfStackStyle} data-testid="fitness-experiences">
        <div style={sfSectionHeadStyle}>
          <h3 style={cfHeadingStyle}>
            {t('m16eExpHeading', { العدد: view.experiences.length })}
          </h3>
          {act('EXPERIENCE', 'm16eExpNew')}
        </div>
        {view.experiences.length === 0 ? (
          <p style={cfQuietStyle}>{t('m16eExpNone')}</p>
        ) : (
          <ul style={cfListStyle}>{view.experiences.map(experienceCard)}</ul>
        )}
      </section>

      <section style={cfStackStyle} data-testid="fitness-exams">
        <div style={sfSectionHeadStyle}>
          <h3 style={cfHeadingStyle}>
            {t('m16eExamHeading', { العدد: view.exams.length })}
          </h3>
          {act('EXAM', 'm16eExamNew')}
        </div>
        {examLine && view.ladder !== null ? (
          <p style={cfLineStyle} data-exam-state={exam?.state}>
            {examLine}
            {exam?.state === 'MUST_WAIT' && exam.courseHoursAsked !== null
              ? ` ${t('m16eExamStateWaitCourses', {
                  الساعات: formatNumber(exam.courseHoursAsked, language),
                })}`
              : null}
          </p>
        ) : null}
        {view.exams.length === 0 ? (
          view.ladder === null ? (
            <p style={cfQuietStyle}>{t('m16eExamNone')}</p>
          ) : null
        ) : (
          <ul style={cfListStyle}>{view.exams.map(examCard)}</ul>
        )}
      </section>

      <section style={cfStackStyle} data-testid="fitness-declarations">
        <div style={sfSectionHeadStyle}>
          <h3 style={cfHeadingStyle}>{t('m16eDecHeading')}</h3>
          {manage && view.declaration.asked ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => open('DECLARATION')}
              data-testid="fitness-open-declaration"
            >
              {view.declaration.recordedThisYear
                ? t('m16eDecOther')
                : t('m16eDecNew', { السنة: view.declaration.year })}
            </Button>
          ) : null}
        </div>
        <p style={cfLineStyle} data-declaration-line="">
          {view.declaration.asked
            ? t(
                view.declaration.recordedThisYear
                  ? 'm16eDecThisYear'
                  : 'm16eDecMissing',
                { السنة: view.declaration.year },
              )
            : t('m16eDecNotAsked')}
        </p>
        {view.declarations.length === 0 ? null : (
          <ul style={cfListStyle}>
            {view.declarations.map((row) => (
              <li key={row.id} style={cfCardStyle} data-declaration={row.id}>
                <h4 style={m12bNameStyle}>
                  {t('m16eDecYearLine', {
                    السنة: row.year,
                    التاريخ: day(row.declaredOn),
                  })}
                </h4>
                <p style={cfLineStyle} dir="auto">
                  {row.noExecutiveWork && row.noOtherBrokerInterest
                    ? t('m16eDecClean')
                    : t('m16eDecDisclosed', { التفصيل: row.note ?? '' })}
                </p>
                <p style={cfQuietStyle}>
                  {t('m16eRecordedBy', {
                    الاسم: who(row.recordedByName),
                    التاريخ: day(row.recordedAt),
                  })}
                </p>
                {latePapers(row.recordedAt, [[t('m16eDecPaper'), row.papers]])}
                {row.documentId === null ? (
                  manage ? (
                    <p style={cfQuietStyle}>{t('m11sDecNoPaper')}</p>
                  ) : null
                ) : (
                  <div style={cfRowStyle}>
                    {paper(
                      row.documentId,
                      row.papers,
                      t('m16eDecPaper'),
                      `declaration-file-${row.id}`,
                    )}
                    {addPaperButton(
                      'DECLARATION',
                      row.id,
                      t('m16eDecYearLine', {
                        السنة: row.year,
                        التاريخ: day(row.declaredOn),
                      }),
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {panel === 'STANDING' ? <StandingPanel {...panelProps} /> : null}
      {panel === 'QUALIFICATION' ? (
        <QualificationPanel {...panelProps} />
      ) : null}
      {panel === 'EXPERIENCE' ? <ExperiencePanel {...panelProps} /> : null}
      {panel === 'EXAM' ? <ExamPanel {...panelProps} /> : null}
      {panel === 'DECLARATION' ? <DeclarationPanel {...panelProps} /> : null}
      {panel !== null && typeof panel === 'object' && 'addPaperTo' in panel ? (
        <AddPaperPanel
          {...panelProps}
          target={panel}
          onDone={(next) => done(next, 'm11sPaperAdded')}
        />
      ) : null}
      {panel !== null && typeof panel === 'object' && 'kind' in panel ? (
        <WithdrawPanel
          {...panelProps}
          target={panel}
          onDone={(next) => done(next, 'm16eWithdrawDone')}
        />
      ) : null}
    </div>
  );
}
