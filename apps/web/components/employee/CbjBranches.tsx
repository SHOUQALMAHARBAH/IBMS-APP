'use client';

import { useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { ApiError } from '../../lib/auth/api-client';
import { useLanguage } from '../../lib/i18n/language-context';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { formatDate } from '../../lib/i18n/format';
import type { InsuranceLine } from '../../lib/insurer/insurance-line-api';
import { downloadFitnessPaper } from '../../lib/staff/employee-fitness-api';
import {
  addCbjApprovalBranch,
  declareCbjApprovalBranch,
  removeCbjApprovalBranch,
  updateCbjApprovalBranch,
  type CbjApproval,
  type CbjApprovalBranch,
  type CbjApprovalBranchLine,
} from '../../lib/supporting-operations/employee-api';
import {
  Badge,
  Button,
  ConfirmButton,
  DateField,
  ErrorState,
  Field,
  Form,
  Note,
  Select,
  SidePanel,
} from '../ui';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { m12bHeadStyle, m12bNameStyle } from '../module12/module12b.styles';
import { StoredFileButton } from '../module12/Module12bShared';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import { PaperField, withoutPlusSign } from '../broker-relations/shared';
import { APPROVAL_EXPIRY_WORD, EXPIRY_TONE } from './fitness-words';
import {
  CheckRow,
  NoteField,
  PanelSubmit,
  useAct,
  usePaperIds,
} from './staff-form';
import { sfQuoteStyle, sfSectionHeadStyle } from './staff-file.styles';

/*
 * MODULE 16 items 5 and 6 — the Central Bank's approval, line by line: approved on, ends on, and
 * the paper. A line whose end is near or past is SAID; nothing is blocked by it.
 *
 * A line of the OTHER type of insurance is refused by the api until the office declares it. The
 * panel then opens the article, a reason and an unticked acknowledgement, on what was typed.
 */

const TWO_TYPES = 'ONE_PERSON_TWO_TYPES_NEEDS_DECLARATION';

export function CbjBranches({
  employeeId,
  approval,
  lines,
  canUpdate,
  onChanged,
}: {
  employeeId: string;
  approval: CbjApproval;
  lines: InsuranceLine[];
  canUpdate: boolean;
  onChanged: () => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const canReadPapers = hasPermission(user, 'employee.fitness.read');
  const removal = useAct('cbjApprovalGenericError');
  const [panel, setPanel] = useState<'ADD' | CbjApprovalBranch | null>(null);
  const day = (iso: string) => formatDate(iso, language);
  const nameOf = (branch: CbjApprovalBranch) =>
    language === 'AR' ? branch.nameAr : branch.nameEn;
  const declared = approval.twoTypes?.declared ?? null;

  function done() {
    setPanel(null);
    onChanged();
  }

  return (
    <div style={cfStackStyle}>
      <div style={sfSectionHeadStyle}>
        <h4 style={cfHeadingStyle}>{t('m16eCbjLinesHeading')}</h4>
        {canUpdate ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPanel('ADD')}
            data-testid={`cbj-approval-add-branch-${employeeId}`}
          >
            {t('m16eCbjAdd')}
          </Button>
        ) : null}
      </div>

      {declared ? (
        <Note tone="info" data-testid="cbj-two-types-declared">
          <span dir="auto">
            {t('m16eCbjTwoDeclared', {
              الاسم: declared.byName ?? t('m16ePersonGone'),
              التاريخ: day(declared.at),
            })}{' '}
            {t('m16eCbjTwoDeclaredReason', { السبب: declared.reason })}
          </span>
        </Note>
      ) : null}
      {removal.error ? <ErrorState title={removal.error} /> : null}

      {approval.branches.length === 0 ? (
        <p style={cfQuietStyle} data-cbj-approval-no-branches="">
          {t('cbjApprovalNoBranches')}
        </p>
      ) : (
        <ul style={cfListStyle} data-cbj-approval-branches="">
          {approval.branches.map((branch) => {
            const expiry = branch.expiry ?? 'NONE';
            const documentId = branch.documentId ?? null;
            return (
              <li
                key={branch.id}
                style={cfCardStyle}
                data-cbj-branch={branch.id}
              >
                <div style={m12bHeadStyle}>
                  <h5 style={m12bNameStyle}>
                    <bdi>{nameOf(branch)}</bdi>
                  </h5>
                  <Badge tone="brand">
                    {t(ENUM_LABEL.InsuranceLineCategory[branch.category])}
                  </Badge>
                </div>
                <p style={cfLineStyle}>
                  {branch.approvedOn
                    ? t('m16eCbjApprovedLine', {
                        التاريخ: day(branch.approvedOn),
                      })
                    : t('m16eCbjApprovedUnknown')}
                </p>
                <div>
                  <Badge tone={EXPIRY_TONE[expiry]} data-branch-expiry={expiry}>
                    {t(APPROVAL_EXPIRY_WORD[expiry], {
                      التاريخ: branch.expiresOn ? day(branch.expiresOn) : '',
                    })}
                  </Badge>
                </div>
                <div style={cfRowStyle}>
                  {documentId !== null && canReadPapers ? (
                    <StoredFileButton
                      label={t('m16eCbjOpenPaper')}
                      fileName={t('m16eCbjOpenPaper')}
                      fetchFile={() =>
                        downloadFitnessPaper(employeeId, documentId)
                      }
                      testId={`cbj-branch-paper-${branch.id}`}
                    />
                  ) : null}
                  {canUpdate ? (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setPanel(branch)}
                        data-testid={`cbj-branch-edit-${branch.id}`}
                      >
                        {t('m16eCbjEdit')}
                      </Button>
                      <ConfirmButton
                        variant="ghost"
                        size="sm"
                        triggerLabel={t('cbjApprovalRemoveBranch')}
                        heading={t('cbjApprovalRemoveBranch')}
                        body={t('m16eCbjRemoveBody', {
                          الفرع: nameOf(branch),
                        })}
                        confirmLabel={t('cbjApprovalRemoveBranch')}
                        cancelLabel={t('commonCancel')}
                        onConfirm={() =>
                          removal.run(async () => {
                            await removeCbjApprovalBranch(
                              employeeId,
                              branch.id,
                            );
                            onChanged();
                          })
                        }
                        testId={`cbj-branch-remove-${branch.id}`}
                      />
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {panel === null ? null : (
        <BranchPanel
          employeeId={employeeId}
          approval={approval}
          branch={panel === 'ADD' ? null : panel}
          lines={lines}
          onClose={() => setPanel(null)}
          onDone={done}
        />
      )}
    </div>
  );
}

function BranchPanel({
  employeeId,
  approval,
  branch,
  lines,
  onClose,
  onDone,
}: {
  employeeId: string;
  approval: CbjApproval;
  /** The line being edited; null while one is being added. */
  branch: CbjApprovalBranch | null;
  lines: InsuranceLine[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  // The store of an employee's papers belongs to the fitness file, whatever the paper is for.
  const canAttach = hasPermission(user, 'employee.fitness.manage');
  const canDeclare = hasPermission(user, 'declared-act.two-types.declare');
  const { busy, error, setError, run } = useAct('cbjApprovalGenericError');
  const idOf = usePaperIds(employeeId);
  const [lineId, setLineId] = useState('');
  const [approvedOn, setApprovedOn] = useState(branch?.approvedOn ?? '');
  const [expiresOn, setExpiresOn] = useState(branch?.expiresOn ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [declaring, setDeclaring] = useState(false);
  const [reason, setReason] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);

  async function days() {
    return {
      approvedOn: approvedOn || undefined,
      expiresOn: expiresOn || undefined,
      // The api writes all three as sent, so the paper already kept is named again.
      documentId: (await idOf(file)) ?? branch?.documentId ?? undefined,
    };
  }

  function chosen(): CbjApprovalBranchLine | null {
    const line = lines.find((l) => l.id === lineId);
    if (!line) return null;
    return line.isStandard
      ? { insuranceLineId: line.id }
      : { officeInsuranceLineId: line.id };
  }

  function save() {
    void run(async () => {
      if (branch !== null) {
        await updateCbjApprovalBranch(employeeId, branch.id, await days());
        onDone();
        return;
      }
      const line = chosen();
      if (line === null) return;
      const body = { ...line, ...(await days()) };
      if (declaring) {
        await declareCbjApprovalBranch(employeeId, {
          ...body,
          reason: reason.trim(),
          acknowledged,
        });
        onDone();
        return;
      }
      try {
        await addCbjApprovalBranch(employeeId, body);
        onDone();
      } catch (err) {
        if (!(err instanceof ApiError && err.code === TWO_TYPES)) throw err;
        if (canDeclare && approval.twoTypes) setDeclaring(true);
        else setError(t('m16eCbjTwoNoCode'));
      }
    });
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      heading={
        branch === null
          ? withoutPlusSign(t('m16eCbjAdd'))
          : t('m16eCbjEditHeading', {
              الفرع: language === 'AR' ? branch.nameAr : branch.nameEn,
            })
      }
      closeLabel={t('commonClose')}
      error={error}
      testId="cbj-branch-panel"
    >
      <Form
        labels={{
          branchLineId: t('m16eCbjLine'),
          approvedOn: t('m16eCbjApprovedOn'),
          expiresOn: t('m16eCbjExpiresOn'),
          paper: t('m16eCbjPaper'),
          reason: t('m16eCbjTwoReason'),
          acknowledged: t('m16eCbjTwoAcknowledged'),
        }}
        style={brPanelStackStyle}
        onValidSubmit={save}
      >
        {declaring && approval.twoTypes ? (
          <div style={cfStackStyle} data-testid="cbj-two-types-step">
            <h4 style={cfHeadingStyle}>{t('m16eCbjTwoHeading')}</h4>
            <p style={cfLineStyle}>{t('m16eCbjTwoIntro')}</p>
            <blockquote style={sfQuoteStyle} data-article="two-types">
              {approval.twoTypes.articleText}
            </blockquote>
            <NoteField
              label={t('m16eCbjTwoReason')}
              hint={t('m16eReasonHint')}
              name="reason"
              required
              minLength={10}
              value={reason}
              onChange={setReason}
              testId="cbj-two-types-reason"
            />
            <CheckRow
              checked={acknowledged}
              onChange={setAcknowledged}
              name="acknowledged"
              required
              testId="cbj-two-types-acknowledge"
            >
              {approval.twoTypes.acknowledgementText}
            </CheckRow>
            <div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDeclaring(false);
                  setAcknowledged(false);
                  setError(null);
                }}
                data-testid="cbj-two-types-back"
              >
                {t('m16eCbjTwoBack')}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {branch === null ? (
              <Field label={t('m16eCbjLine')} name="branchLineId" required>
                {(props) => (
                  <Select
                    {...props}
                    name="branchLineId"
                    required
                    value={lineId}
                    onChange={(e) => {
                      setLineId(e.target.value);
                      setError(null);
                    }}
                    data-testid="cbj-branch-line"
                  >
                    <option value="">{t('m10ChooseOne')}</option>
                    {lines.map((line) => (
                      <option key={line.id} value={line.id}>
                        {`${language === 'AR' ? line.nameAr : line.nameEn} · ${t(
                          ENUM_LABEL.InsuranceLineCategory[line.category],
                        )}`}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            ) : null}
            <DateField
              label={t('m16eCbjApprovedOn')}
              name="approvedOn"
              notFuture
              value={approvedOn}
              onChange={setApprovedOn}
              testId="cbj-branch-approved"
            />
            <DateField
              label={t('m16eCbjExpiresOn')}
              hint={t('m16eCbjExpiresHint')}
              name="expiresOn"
              value={expiresOn}
              onChange={setExpiresOn}
              testId="cbj-branch-expires"
            />
            {canAttach ? (
              <PaperField
                label={t('m16eCbjPaper')}
                hint={t(
                  branch?.documentId ? 'm16eCbjPaperKept' : 'm16ePaperHint',
                )}
                name="paper"
                file={file}
                onChoose={setFile}
                testId="cbj-branch-paper"
              />
            ) : (
              <p style={cfQuietStyle}>{t('m16eCbjPaperNeedsCode')}</p>
            )}
          </>
        )}
        <PanelSubmit
          label={t(declaring ? 'm16eCbjTwoSubmit' : 'm16eSave')}
          busy={busy}
          testId="cbj-branch-save"
        />
      </Form>
    </SidePanel>
  );
}
