'use client';

import { useState } from 'react';
import { hasPermission } from '../../lib/auth/permissions';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  addSubProcessor,
  approveSubProcessor,
  endSubProcessor,
  objectToSubProcessor,
  type SubProcessor,
} from '../../lib/supporting-operations/vendor-relationship-api';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import {
  CheckRow,
  NoteField,
  PanelSubmit,
  TextField,
} from '../employee/staff-form';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Form,
  Note,
  SidePanel,
  type BadgeTone,
} from '../ui';
import { CombinedDutyReasonField } from '../ui/CombinedDutyReasonField';
import { useVendorPanel, type VendorPaneProps } from './vendor-pane';

type Panel =
  { of: 'add' } | { of: 'object' | 'approve' | 'end'; sub: SubProcessor };

const STATE: Record<
  SubProcessor['state'],
  { key: TranslationKey; tone: BadgeTone }
> = {
  WAITING: { key: 'c1vSubState_WAITING', tone: 'warning' },
  APPROVED: { key: 'c1vSubState_APPROVED', tone: 'success' },
  OBJECTED: { key: 'c1vSubState_OBJECTED', tone: 'danger' },
  ENDED: { key: 'c1vSubState_ENDED', tone: 'neutral' },
};
const HEADING: Record<Panel['of'], TranslationKey> = {
  add: 'c1vSubAdd',
  object: 'c1vSubObject',
  approve: 'c1vSubApprove',
  end: 'c1vSubEnd',
};

/** PRIV-STD-04, 6.6: who the vendor works with, each approved or objected to before it is given data. */
export function SubProcessorPane({
  vendor,
  relationship,
  user,
  reload,
}: VendorPaneProps) {
  const { t, language } = useLanguage();
  const panel = useVendorPanel<Panel>(reload);
  const mayWrite = hasPermission(user, 'vendor.update');
  const mayApprove = hasPermission(user, 'dpa.approve');
  const ended = vendor.terminationDataReturnConfirmedAt !== null;
  const combined = user.dutySegregationMode === 'COMBINED';
  const said = relationship.usesSubProcessors;
  const open = panel.panel;

  const approve = (sub: SubProcessor, reason?: string) =>
    panel.send(
      () => approveSubProcessor(vendor.id, sub.id, reason),
      t('c1vSubApproved'),
    );

  return (
    <div style={cfStackStyle} data-testid="vendor-subs">
      {said && relationship.subProcessors.length === 0 ? (
        <Note tone="warning">{t('c1vSubSaidSome')}</Note>
      ) : null}
      {mayWrite && !ended ? (
        <div style={cfRowStyle}>
          <Button
            variant="primary"
            onClick={() => panel.open({ of: 'add' })}
            data-testid="sub-add"
          >
            {t('c1vSubAdd')}
          </Button>
        </div>
      ) : null}
      {relationship.subProcessors.length === 0 ? (
        <EmptyState
          title={t('c1vSubEmpty')}
          description={t(said === false ? 'c1vSubSaidNone' : 'c1vSubEmptyNext')}
        />
      ) : (
        relationship.subProcessors.map((sub) => (
          <section
            key={sub.id}
            style={cfCardStyle}
            data-sub={sub.id}
            data-state={sub.state}
          >
            <div style={cfRowStyle}>
              <h3 style={cfHeadingStyle}>
                <bdi>{sub.name}</bdi>
              </h3>
              <Badge tone={STATE[sub.state].tone}>
                {t(STATE[sub.state].key)}
              </Badge>
              <Badge tone={sub.outsideJordan ? 'warning' : 'neutral'}>
                {t(sub.outsideJordan ? 'c1vSubOutsideShort' : 'c1vSubInside')}
              </Badge>
            </div>
            <p style={cfLineStyle} dir="auto">
              {sub.service}
            </p>
            <p style={cfQuietStyle}>
              {sub.approvedByName && sub.approvedOn
                ? t('c1vSubApprovedBy', {
                    الاسم: sub.approvedByName,
                    التاريخ: formatDate(sub.approvedOn, language),
                  })
                : t('c1vSubAddedBy', {
                    الاسم: sub.recordedByName ?? '',
                    التاريخ: formatDate(sub.recordedAt, language),
                  })}
            </p>
            {sub.state === 'WAITING' && (mayApprove || mayWrite) ? (
              <div style={cfRowStyle}>
                {mayApprove && !ended && (!sub.recordedByMe || combined) ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      sub.recordedByMe
                        ? panel.open({ of: 'approve', sub })
                        : approve(sub)
                    }
                    data-testid="sub-approve"
                  >
                    {t('c1vSubApprove')}
                  </Button>
                ) : null}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => panel.open({ of: 'object', sub })}
                  data-testid="sub-object"
                >
                  {t('c1vSubObject')}
                </Button>
                {mayApprove && sub.recordedByMe && !combined ? (
                  <span style={cfQuietStyle}>{t('c1vSubOther')}</span>
                ) : null}
              </div>
            ) : null}
            {sub.state === 'APPROVED' && mayWrite ? (
              <div style={cfRowStyle}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => panel.open({ of: 'end', sub })}
                  data-testid="sub-end"
                >
                  {t('c1vSubEnd')}
                </Button>
              </div>
            ) : null}
          </section>
        ))
      )}
      {open === null && panel.error ? <p role="alert">{panel.error}</p> : null}

      <SidePanel
        open={open !== null && open.of !== 'end'}
        heading={open ? t(HEADING[open.of]) : ''}
        closeLabel={t('commonClose')}
        onClose={panel.close}
        error={panel.error}
        testId="vendor-sub-panel"
      >
        {open?.of === 'add' ? (
          <AddForm
            busy={panel.busy}
            onSave={(input) =>
              panel.send(
                () => addSubProcessor(vendor.id, input),
                t('c1vSubAdded'),
              )
            }
          />
        ) : open?.of === 'object' ? (
          <ReasonForm
            busy={panel.busy}
            onSave={(reason) =>
              panel.send(
                () => objectToSubProcessor(vendor.id, open.sub.id, reason),
                t('c1vSubObjected'),
              )
            }
          />
        ) : open?.of === 'approve' ? (
          <OwnApprovalForm
            sub={open.sub}
            busy={panel.busy}
            onSave={(reason) => approve(open.sub, reason)}
          />
        ) : null}
      </SidePanel>
      <ConfirmDialog
        open={open?.of === 'end'}
        heading={t('c1vSubEnd')}
        body={
          open?.of === 'end' ? t('c1vSubEndAsk', { الاسم: open.sub.name }) : ''
        }
        confirmLabel={t('c1vSubEnd')}
        cancelLabel={t('commonCancel')}
        tone="primary"
        busy={panel.busy}
        onConfirm={() =>
          open?.of === 'end' &&
          panel.send(
            () => endSubProcessor(vendor.id, open.sub.id),
            t('c1vSubEnded'),
          )
        }
        onCancel={panel.close}
      />
      {panel.toast}
    </div>
  );
}

function AddForm({
  busy,
  onSave,
}: {
  busy: boolean;
  onSave: (input: Parameters<typeof addSubProcessor>[1]) => void;
}) {
  const { t } = useLanguage();
  const [name, setName] = useState('');
  const [service, setService] = useState('');
  const [outsideJordan, setOutside] = useState(false);
  return (
    <Form
      labels={{ name: t('c1vSubName'), service: t('c1vSubService') }}
      onValidSubmit={() =>
        onSave({ name: name.trim(), service: service.trim(), outsideJordan })
      }
      style={cfFormStyle}
    >
      <TextField
        label={t('c1vSubName')}
        name="name"
        required
        maxLength={200}
        value={name}
        onChange={setName}
        testId="sub-name"
      />
      <TextField
        label={t('c1vSubService')}
        name="service"
        required
        maxLength={500}
        value={service}
        onChange={setService}
        testId="sub-service"
      />
      <CheckRow
        checked={outsideJordan}
        onChange={setOutside}
        testId="sub-outside"
      >
        {t('c1vSubOutside')}
      </CheckRow>
      <PanelSubmit label={t('c1vSubSave')} busy={busy} testId="sub-save" />
    </Form>
  );
}

function ReasonForm({
  busy,
  onSave,
}: {
  busy: boolean;
  onSave: (reason: string) => void;
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{ reason: t('c1vSubObjectWhy') }}
      onValidSubmit={() => onSave(reason.trim())}
      style={cfFormStyle}
    >
      <NoteField
        label={t('c1vSubObjectWhy')}
        name="reason"
        required
        minLength={10}
        value={reason}
        onChange={setReason}
        testId="sub-object-reason"
      />
      <PanelSubmit
        label={t('c1vSubObjectSave')}
        busy={busy}
        testId="sub-object-save"
      />
    </Form>
  );
}

function OwnApprovalForm({
  sub,
  busy,
  onSave,
}: {
  sub: SubProcessor;
  busy: boolean;
  onSave: (reason: string) => void;
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{}}
      onValidSubmit={() => onSave(reason.trim())}
      style={cfFormStyle}
    >
      <CombinedDutyReasonField
        id={sub.id}
        value={reason}
        onChange={setReason}
      />
      <PanelSubmit
        label={t('c1vSubApprove')}
        busy={busy}
        testId="sub-approve-save"
      />
    </Form>
  );
}
