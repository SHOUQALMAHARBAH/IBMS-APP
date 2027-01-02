'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { retentionCategoryName } from '../../lib/pdpl/retention-category-name';
import {
  setRetentionCategoryOwner,
  type RetentionScheduleItem,
} from '../../lib/pdpl/retention-disposal-api';
import {
  cfFormStyle,
  cfLineStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { PanelSubmit, useAct } from '../employee/staff-form';
import { DepartmentField, departmentWord } from '../pdpl/OwnerDepartment';
import { Button, Form, SidePanel } from '../ui';

/** PRIV-STD-03, 6.2 — the department that answers for a category, and who may name it. */
export function CategoryOwner({
  item,
  mayChange,
  onChanged,
}: {
  item: RetentionScheduleItem;
  mayChange: boolean;
  onChanged: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [department, setDepartment] = useState(item.ownerDepartment?.id ?? '');
  const { busy, error, run } = useAct('c1vActFailed');
  const category =
    retentionCategoryName(item.recordCategory, language) ?? item.recordCategory;
  return (
    <div style={cfTightStackStyle} data-category-owner={item.recordCategory}>
      <span>
        {item.ownerDepartment
          ? departmentWord(item.ownerDepartment, language)
          : t('c1vNoOwner')}
      </span>
      {mayChange ? (
        <div>
          <Button size="sm" onClick={() => setOpen(true)}>
            {t(item.ownerDepartment ? 'c1vChangeOwner' : 'c1vNameOwner')}
          </Button>
        </div>
      ) : null}
      <SidePanel
        open={open}
        heading={t('c1vOwnerHeading')}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(false)}
        error={error}
        testId="category-owner-panel"
      >
        {open ? (
          <Form
            labels={{ ownerDepartmentId: t('c1vOwnerDepartment') }}
            onValidSubmit={() =>
              void run(async () => {
                await setRetentionCategoryOwner(item.id, department);
                setOpen(false);
                await onChanged();
              })
            }
            style={cfFormStyle}
          >
            <p style={cfLineStyle}>{category}</p>
            <DepartmentField value={department} onChange={setDepartment} />
            <PanelSubmit
              label={t('c1vOwnerSave')}
              busy={busy}
              testId="category-owner-save"
            />
          </Form>
        ) : null}
      </SidePanel>
    </div>
  );
}
