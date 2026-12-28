'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import {
  CAPACITIES,
  EXAM_OUTCOMES,
  EXPERIENCE_KINDS,
  QUALIFICATION_LEVELS,
  EXPERIENCE_PAPERS,
  addFitnessDeclaration,
  addFitnessEntryPaper,
  addFitnessExam,
  addFitnessExperience,
  addFitnessQualification,
  setFitnessStanding,
  withdrawFitnessEntry,
  type EmployeeFitness,
  type ExamOutcome,
  type ExemptionGround,
  type ExperienceKind,
  type ExperiencePaper,
  type InsuranceCategory,
  type QualificationLevel,
  type RegulatedCapacity,
  type WithdrawableKind,
} from '../../lib/staff/employee-fitness-api';
import { DateField, Form, SidePanel } from '../ui';
import { cfLineStyle } from '../claim/claim-follow.styles';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import { PaperField, withoutPlusSign } from '../broker-relations/shared';
import {
  CAPACITY_WORD,
  EXPERIENCE_PAPER_WORD,
  EXPERIENCE_WORD,
  GROUND_WORD,
  LEVEL_WORD,
  OUTCOME_WORD,
} from './fitness-words';
import {
  CheckRow,
  ChoiceField,
  NoteField,
  PanelSubmit,
  TextField,
  useAct,
  usePaperIds,
} from './staff-form';
import { sfQuoteStyle } from './staff-file.styles';

/*
 * MODULE 16 — the panels of the fitness tab, one per act.
 *
 * ⛔ None of them judges: what is asked and why is the article's, quoted from the api, and the
 * api refuses what cannot be recorded. A refusal is in the panel, with what was typed kept.
 */

export interface FitnessPanelProps {
  view: EmployeeFitness;
  onClose: () => void;
  onDone: (next: EmployeeFitness) => void;
}

const REASON_MIN = 10;
const text = (value: string): string | undefined => value.trim() || undefined;

type YesNo = 'YES' | 'NO';
const yesNo = (value: boolean | null): YesNo | '' =>
  value === null ? '' : value ? 'YES' : 'NO';

export function StandingPanel({ view, onClose, onDone }: FitnessPanelProps) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('m16eActionError');
  const [capacity, setCapacity] = useState<RegulatedCapacity | ''>(
    view.capacity ?? '',
  );
  const [resides, setResides] = useState(yesNo(view.residence.residesInJordan));
  const [fullTime, setFullTime] = useState(yesNo(view.residence.worksFullTime));
  const answers = [
    { value: 'YES' as const, label: t('m16eYes') },
    { value: 'NO' as const, label: t('m16eNo') },
  ];
  // Only an answer that changed is sent: the api writes who recorded it, and when.
  const answered = (next: YesNo | '', was: boolean | null) =>
    next === '' || next === yesNo(was) ? undefined : next === 'YES';

  return (
    <SidePanel
      open
      onClose={onClose}
      heading={t('m16eStandingHeading')}
      closeLabel={t('commonClose')}
      error={error}
      testId="fitness-standing-panel"
    >
      <Form
        labels={{
          capacity: t('m16eCapacity'),
          residesInJordan: t('m16eResides'),
          worksFullTime: t('m16eFullTime'),
        }}
        style={brPanelStackStyle}
        onValidSubmit={() =>
          void run(async () =>
            onDone(
              await setFitnessStanding(view.employeeId, {
                capacity: capacity === '' ? null : capacity,
                residesInJordan: answered(
                  resides,
                  view.residence.residesInJordan,
                ),
                worksFullTime: answered(fullTime, view.residence.worksFullTime),
              }),
            ),
          )
        }
      >
        <ChoiceField
          label={t('m16eCapacity')}
          hint={t('m16eCapacityHint')}
          name="capacity"
          value={capacity}
          onChange={setCapacity}
          emptyLabel={t('m16eCapacityNone')}
          options={CAPACITIES.map((value) => ({
            value,
            label: t(CAPACITY_WORD[value]),
          }))}
          testId="fitness-capacity"
        />
        <blockquote style={sfQuoteStyle} data-article="residence">
          <strong>{t('m16eClause', { البند: view.residence.clause })}</strong>
          <br />
          {view.residence.articleText}
        </blockquote>
        <ChoiceField
          label={t('m16eResides')}
          name="residesInJordan"
          value={resides}
          onChange={setResides}
          emptyLabel={t('m16eNotRecorded')}
          options={answers}
          testId="fitness-resides"
        />
        <ChoiceField
          label={t('m16eFullTime')}
          name="worksFullTime"
          value={fullTime}
          onChange={setFullTime}
          emptyLabel={t('m16eNotRecorded')}
          options={answers}
          testId="fitness-full-time"
        />
        <PanelSubmit
          label={t('m16eSave')}
          busy={busy}
          testId="fitness-standing-save"
        />
      </Form>
    </SidePanel>
  );
}

export function QualificationPanel({
  view,
  onClose,
  onDone,
}: FitnessPanelProps) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('m16eActionError');
  const idOf = usePaperIds(view.employeeId);
  const [level, setLevel] = useState<QualificationLevel | ''>('');
  const [subject, setSubject] = useState('');
  const [issuer, setIssuer] = useState('');
  const [awardedOn, setAwardedOn] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [special, setSpecial] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  return (
    <SidePanel
      open
      onClose={onClose}
      heading={withoutPlusSign(t('m16eQualNew'))}
      closeLabel={t('commonClose')}
      error={error}
      testId="fitness-qualification-panel"
    >
      <Form
        labels={{
          level: t('m16eQualLevel'),
          subject: t('m16eQualSubject'),
          issuer: t('m16eQualIssuer'),
          awardedOn: t('m16eQualAwarded'),
          expiresOn: t('m16eQualExpires'),
          paper: t('m16eQualPaper'),
        }}
        style={brPanelStackStyle}
        onValidSubmit={() => {
          if (level === '') return;
          void run(async () =>
            onDone(
              await addFitnessQualification(view.employeeId, {
                level,
                subject: subject.trim(),
                issuer: issuer.trim(),
                awardedOn: awardedOn || undefined,
                expiresOn: expiresOn || undefined,
                servesSpecialLines: special,
                documentId: await idOf(file),
              }),
            ),
          );
        }}
      >
        <ChoiceField
          label={t('m16eQualLevel')}
          name="level"
          required
          value={level}
          onChange={setLevel}
          emptyLabel={t('m10ChooseOne')}
          options={QUALIFICATION_LEVELS.map((value) => ({
            value,
            label: t(LEVEL_WORD[value]),
          }))}
          testId="qualification-level"
        />
        <TextField
          label={t('m16eQualSubject')}
          name="subject"
          required
          maxLength={200}
          value={subject}
          onChange={setSubject}
          testId="qualification-subject"
        />
        <TextField
          label={t('m16eQualIssuer')}
          name="issuer"
          required
          maxLength={200}
          value={issuer}
          onChange={setIssuer}
          testId="qualification-issuer"
        />
        <DateField
          label={t('m16eQualAwarded')}
          name="awardedOn"
          notFuture
          value={awardedOn}
          onChange={setAwardedOn}
          testId="qualification-awarded"
        />
        <DateField
          label={t('m16eQualExpires')}
          hint={t('m16eQualExpiresHint')}
          name="expiresOn"
          value={expiresOn}
          onChange={setExpiresOn}
          testId="qualification-expires"
        />
        <CheckRow
          checked={special}
          onChange={setSpecial}
          testId="qualification-special"
        >
          {t('m16eQualSpecial')}
        </CheckRow>
        <PaperField
          label={t('m16eQualPaper')}
          hint={t('m16ePaperHint')}
          name="paper"
          file={file}
          onChoose={setFile}
          testId="qualification-paper"
        />
        <PanelSubmit
          label={t('m16eSave')}
          busy={busy}
          testId="qualification-save"
        />
      </Form>
    </SidePanel>
  );
}

export function ExperiencePanel({ view, onClose, onDone }: FitnessPanelProps) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('m16eActionError');
  const idOf = usePaperIds(view.employeeId);
  const [kind, setKind] = useState<ExperienceKind | ''>('');
  const [employerName, setEmployerName] = useState('');
  const [category, setCategory] = useState<InsuranceCategory | ''>('');
  const [linesNote, setLinesNote] = useState('');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [letter, setLetter] = useState<File | null>(null);
  const [description, setDescription] = useState<File | null>(null);
  const [social, setSocial] = useState<File | null>(null);

  return (
    <SidePanel
      open
      onClose={onClose}
      heading={withoutPlusSign(t('m16eExpNew'))}
      closeLabel={t('commonClose')}
      error={error}
      testId="fitness-experience-panel"
    >
      <Form
        labels={{
          kind: t('m16eExpKind'),
          employerName: t('m16eExpEmployer'),
          category: t('m16eExpCategory'),
          linesNote: t('m16eExpLines'),
          startsOn: t('m16eExpStarts'),
          endsOn: t('m16eExpEnds'),
          certifiedLetter: t('m16eExpLetter'),
          jobDescription: t('m16eExpJobDescription'),
          socialSecurity: t('m16eExpSocialSecurity'),
        }}
        style={brPanelStackStyle}
        onValidSubmit={() => {
          if (kind === '' || category === '') return;
          void run(async () => {
            // One paper after another: the api takes one file a request.
            const certifiedLetterDocumentId = await idOf(letter);
            const jobDescriptionDocumentId = await idOf(description);
            const socialSecurityDocumentId = await idOf(social);
            onDone(
              await addFitnessExperience(view.employeeId, {
                kind,
                employerName: employerName.trim(),
                category,
                linesNote: text(linesNote),
                startsOn,
                endsOn: endsOn || undefined,
                certifiedLetterDocumentId,
                jobDescriptionDocumentId,
                socialSecurityDocumentId,
              }),
            );
          });
        }}
      >
        <ChoiceField
          label={t('m16eExpKind')}
          name="kind"
          required
          value={kind}
          onChange={setKind}
          emptyLabel={t('m10ChooseOne')}
          options={EXPERIENCE_KINDS.map((value) => ({
            value,
            label: t(EXPERIENCE_WORD[value]),
          }))}
          testId="experience-kind"
        />
        <TextField
          label={t('m16eExpEmployer')}
          name="employerName"
          required
          maxLength={200}
          value={employerName}
          onChange={setEmployerName}
          testId="experience-employer"
        />
        <ChoiceField
          label={t('m16eExpCategory')}
          name="category"
          required
          value={category}
          onChange={setCategory}
          emptyLabel={t('m10ChooseOne')}
          options={(['GENERAL', 'LIFE'] as const).map((value) => ({
            value,
            label: t(ENUM_LABEL.InsuranceLineCategory[value]),
          }))}
          testId="experience-category"
        />
        <TextField
          label={t('m16eExpLines')}
          name="linesNote"
          maxLength={500}
          value={linesNote}
          onChange={setLinesNote}
          testId="experience-lines"
        />
        <DateField
          label={t('m16eExpStarts')}
          name="startsOn"
          required
          notFuture
          value={startsOn}
          onChange={setStartsOn}
          testId="experience-starts"
        />
        <DateField
          label={t('m16eExpEnds')}
          hint={t('m16eExpEndsHint')}
          name="endsOn"
          notFuture
          value={endsOn}
          onChange={setEndsOn}
          testId="experience-ends"
        />
        <PaperField
          label={t('m16eExpLetter')}
          hint={t('m16ePaperHint')}
          name="certifiedLetter"
          file={letter}
          onChoose={setLetter}
          testId="experience-letter"
        />
        <PaperField
          label={t('m16eExpJobDescription')}
          name="jobDescription"
          file={description}
          onChoose={setDescription}
          testId="experience-description"
        />
        <PaperField
          label={t('m16eExpSocialSecurity')}
          name="socialSecurity"
          file={social}
          onChoose={setSocial}
          testId="experience-social"
        />
        <PanelSubmit
          label={t('m16eSave')}
          busy={busy}
          testId="experience-save"
        />
      </Form>
    </SidePanel>
  );
}

export function ExamPanel({ view, onClose, onDone }: FitnessPanelProps) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('m16eActionError');
  const idOf = usePaperIds(view.employeeId);
  const [outcome, setOutcome] = useState<ExamOutcome | ''>('');
  const [applicationOn, setApplicationOn] = useState('');
  const [happenedOn, setHappenedOn] = useState('');
  const [ground, setGround] = useState<ExemptionGround | ''>('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const exempt = outcome === 'EXEMPT';
  const exam = view.ladder?.exam;
  // The grounds THIS person's article allows; without an article there is none to choose from.
  const grounds = exam?.grounds ?? [];
  const quoted = grounds.find((g) => g.ground === ground);

  return (
    <SidePanel
      open
      onClose={onClose}
      heading={withoutPlusSign(t('m16eExamNew'))}
      closeLabel={t('commonClose')}
      error={error}
      testId="fitness-exam-panel"
    >
      <Form
        labels={{
          outcome: t('m16eExamOutcome'),
          applicationOn: t('m16eExamApplied'),
          happenedOn: t(exempt ? 'm16eExamExemptedOn' : 'm16eExamHappened'),
          exemptionGround: t('m16eExamGround'),
          note: t('m16eExamNote'),
          paper: t('m16eExamPaper'),
        }}
        style={brPanelStackStyle}
        onValidSubmit={() => {
          if (outcome === '') return;
          void run(async () =>
            onDone(
              await addFitnessExam(view.employeeId, {
                outcome,
                applicationOn: exempt ? undefined : applicationOn,
                happenedOn,
                exemptionGround: exempt && ground !== '' ? ground : undefined,
                note: text(note),
                documentId: exempt ? await idOf(file) : undefined,
              }),
            ),
          );
        }}
      >
        <ChoiceField
          label={t('m16eExamOutcome')}
          name="outcome"
          required
          value={outcome}
          onChange={setOutcome}
          emptyLabel={t('m10ChooseOne')}
          options={EXAM_OUTCOMES.filter(
            (value) => value !== 'EXEMPT' || grounds.length > 0,
          ).map((value) => ({ value, label: t(OUTCOME_WORD[value]) }))}
          testId="exam-outcome"
        />
        {exempt ? (
          <>
            <ChoiceField
              label={t('m16eExamGround')}
              name="exemptionGround"
              required
              value={ground}
              onChange={setGround}
              emptyLabel={t('m10ChooseOne')}
              options={grounds.map((g) => ({
                value: g.ground,
                label: t(GROUND_WORD[g.ground]),
              }))}
              testId="exam-ground"
            />
            {quoted ? (
              <blockquote style={sfQuoteStyle} data-article="exemption">
                <strong>{t('m16eClause', { البند: quoted.clause })}</strong>
                <br />
                {quoted.text}
              </blockquote>
            ) : null}
          </>
        ) : (
          <DateField
            label={t('m16eExamApplied')}
            hint={t('m16eExamAppliedHint')}
            name="applicationOn"
            required
            notFuture
            value={applicationOn}
            onChange={setApplicationOn}
            testId="exam-applied"
          />
        )}
        <DateField
          label={t(exempt ? 'm16eExamExemptedOn' : 'm16eExamHappened')}
          name="happenedOn"
          required
          notFuture
          value={happenedOn}
          onChange={setHappenedOn}
          testId="exam-happened"
        />
        {exempt ? (
          <PaperField
            label={t('m16eExamPaper')}
            hint={t('m16ePaperHint')}
            name="paper"
            required
            file={file}
            onChoose={setFile}
            testId="exam-paper"
          />
        ) : null}
        <NoteField
          label={t('m16eExamNote')}
          name="note"
          value={note}
          onChange={setNote}
          testId="exam-note"
        />
        <PanelSubmit label={t('m16eSave')} busy={busy} testId="exam-save" />
      </Form>
    </SidePanel>
  );
}

export function DeclarationPanel({ view, onClose, onDone }: FitnessPanelProps) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('m16eActionError');
  const idOf = usePaperIds(view.employeeId);
  const asked = view.declaration;
  const taken = new Set(view.declarations.map((d) => d.year));
  const years = [0, 1, 2, 3, 4]
    .map((back) => String(asked.year - back))
    .filter((year) => !taken.has(Number(year)));
  const [year, setYear] = useState<string>(years[0] ?? '');
  const [declaredOn, setDeclaredOn] = useState('');
  const [noExecutiveWork, setNoExecutiveWork] = useState(false);
  const [noOtherBroker, setNoOtherBroker] = useState(false);
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const clean = noExecutiveWork && noOtherBroker;

  return (
    <SidePanel
      open
      onClose={onClose}
      heading={t('m16eDecHeading')}
      closeLabel={t('commonClose')}
      error={error}
      testId="fitness-declaration-panel"
    >
      <Form
        labels={{
          year: t('m16eDecYear'),
          declaredOn: t('m16eDecOn'),
          note: t('m16eDecNote'),
          paper: t('m16eDecPaper'),
        }}
        style={brPanelStackStyle}
        onValidSubmit={() =>
          void run(async () =>
            onDone(
              await addFitnessDeclaration(view.employeeId, {
                year: Number(year),
                declaredOn,
                noExecutiveWork,
                noOtherBrokerInterest: noOtherBroker,
                note: clean ? undefined : text(note),
                documentId: await idOf(file),
              }),
            ),
          )
        }
      >
        <ChoiceField
          label={t('m16eDecYear')}
          name="year"
          required
          value={year}
          onChange={setYear}
          emptyLabel={t('m10ChooseOne')}
          options={years.map((value) => ({ value, label: value }))}
          testId="declaration-year"
        />
        <DateField
          label={t('m16eDecOn')}
          name="declaredOn"
          required
          notFuture
          value={declaredOn}
          onChange={setDeclaredOn}
          testId="declaration-on"
        />
        <blockquote style={sfQuoteStyle} data-article="declaration">
          <strong>{t('m16eClause', { البند: asked.clause })}</strong>
          <br />
          {asked.intro}
        </blockquote>
        <blockquote style={sfQuoteStyle}>{asked.executiveWork}</blockquote>
        <CheckRow
          checked={noExecutiveWork}
          onChange={setNoExecutiveWork}
          testId="declaration-executive"
        >
          {t('m16eDecExecutive')}
        </CheckRow>
        <blockquote style={sfQuoteStyle}>{asked.otherBroker}</blockquote>
        <CheckRow
          checked={noOtherBroker}
          onChange={setNoOtherBroker}
          testId="declaration-broker"
        >
          {t('m16eDecBroker')}
        </CheckRow>
        {clean ? null : (
          <NoteField
            label={t('m16eDecNote')}
            hint={t('m16eDecTickHint')}
            name="note"
            required
            value={note}
            onChange={setNote}
            testId="declaration-note"
          />
        )}
        <PaperField
          label={t('m16eDecPaper')}
          hint={t('m16ePaperHint')}
          name="paper"
          file={file}
          onChoose={setFile}
          testId="declaration-paper"
        />
        <PanelSubmit
          label={t('m16eSave')}
          busy={busy}
          testId="declaration-save"
        />
      </Form>
    </SidePanel>
  );
}

export interface WithdrawTarget {
  kind: WithdrawableKind;
  id: string;
  name: string;
}

/** An entry a late paper goes to. */
export interface AddPaperTarget {
  addPaperTo: WithdrawableKind | 'DECLARATION';
  id: string;
  name: string;
}

export function AddPaperPanel({
  view,
  target,
  onClose,
  onDone,
}: FitnessPanelProps & { target: AddPaperTarget }) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('m16eActionError');
  const idOf = usePaperIds(view.employeeId);
  const [place, setPlace] = useState<ExperiencePaper | ''>('');
  const [file, setFile] = useState<File | null>(null);
  const experience = target.addPaperTo === 'EXPERIENCE';
  return (
    <SidePanel
      open
      onClose={onClose}
      heading={t('m11sPaperAddHeading')}
      closeLabel={t('commonClose')}
      error={error}
      testId="fitness-add-paper-panel"
    >
      <Form
        labels={{ place: t('m11sPaperWhich'), paper: t('m11sPaperFile') }}
        style={brPanelStackStyle}
        onValidSubmit={() =>
          void run(async () => {
            const documentId = await idOf(file);
            if (documentId === undefined) return;
            onDone(
              await addFitnessEntryPaper(view.employeeId, {
                kind: target.addPaperTo,
                id: target.id,
                ...(place === '' ? {} : { place }),
                documentId,
              }),
            );
          })
        }
      >
        <p style={cfLineStyle}>
          {t('m11sPaperAddWhat', { البند: target.name })}
        </p>
        {experience ? (
          <ChoiceField
            label={t('m11sPaperWhich')}
            name="place"
            required
            value={place}
            onChange={setPlace}
            options={EXPERIENCE_PAPERS.map((value) => ({
              value,
              label: t(EXPERIENCE_PAPER_WORD[value]),
            }))}
            emptyLabel={t('m11sPaperChooseWhich')}
            testId="fitness-add-paper-place"
          />
        ) : null}
        <PaperField
          label={t('m11sPaperFile')}
          hint={t('m16ePaperHint')}
          name="paper"
          required
          file={file}
          onChoose={setFile}
          testId="fitness-add-paper-file"
        />
        <PanelSubmit
          label={t('m11sPaperSave')}
          busy={busy}
          testId="fitness-add-paper-save"
        />
      </Form>
    </SidePanel>
  );
}

export function WithdrawPanel({
  view,
  target,
  onClose,
  onDone,
}: FitnessPanelProps & { target: WithdrawTarget }) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('m16eActionError');
  const [reason, setReason] = useState('');
  return (
    <SidePanel
      open
      onClose={onClose}
      heading={t('m16eWithdrawHeading')}
      closeLabel={t('commonClose')}
      error={error}
      testId="fitness-withdraw-panel"
    >
      <Form
        labels={{ reason: t('m16eReason') }}
        style={brPanelStackStyle}
        onValidSubmit={() =>
          void run(async () =>
            onDone(
              await withdrawFitnessEntry(view.employeeId, {
                kind: target.kind,
                id: target.id,
                reason: reason.trim(),
              }),
            ),
          )
        }
      >
        <p style={cfLineStyle}>
          {t('m16eWithdrawWhat', { البند: target.name })}
        </p>
        <NoteField
          label={t('m16eReason')}
          hint={t('m16eReasonHint')}
          name="reason"
          required
          minLength={REASON_MIN}
          value={reason}
          onChange={setReason}
          testId="fitness-withdraw-reason"
        />
        <PanelSubmit
          label={t('m16eWithdrawConfirm')}
          busy={busy}
          testId="fitness-withdraw-save"
        />
      </Form>
    </SidePanel>
  );
}
