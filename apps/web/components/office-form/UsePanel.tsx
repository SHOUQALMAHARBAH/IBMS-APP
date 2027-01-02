'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  setFormUses,
  type UseCell,
  type UseForm,
  type UsePlace,
} from '../../lib/office-form/office-form-api';
import { ORIGIN_WORD } from '../../lib/office-form/form-words';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import {
  cfHeadingStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { CheckRow, PanelSubmit, useAct } from '../employee/staff-form';
import { StateButtons } from '../finance/money-list';
import { Badge, Button, Field, Form, Note, Select, SidePanel } from '../ui';
import { ofChosenStyle, ofPlainGroupStyle } from './office-form.styles';

export interface ChosenPlace {
  name: string;
  cell: UseCell;
  place: UsePlace;
  /** The same kind of insurance under its other requests, to be given the same forms in one act. */
  others: { word: string; place: UsePlace }[];
}

/** The forms of one place: which, in what order, and beside the one the system gave or instead of it. */
export function UsePanel({
  chosen,
  forms,
  toTie,
  onClose,
  onSaved,
}: {
  chosen: ChosenPlace;
  forms: UseForm[];
  /** A form the reader came here to tie: it is in the list already. */
  toTie: string | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const act = useAct('c1fActError');
  const { cell } = chosen;
  const [ids, setIds] = useState<string[]>(() =>
    toTie === null || cell.formIds.includes(toTie)
      ? cell.formIds
      : [...cell.formIds, toTie],
  );
  const [also, setAlso] = useState<string[]>([]);

  const nameOf = (id: string) => forms.find((f) => f.id === id)?.name ?? '';
  const addable = forms.filter((f) => f.activeVersionId && !ids.includes(f.id));
  const off = forms.filter((f) => f.activeVersionId === null);
  const original = cell.defaultFormId;
  const hasOwn = ids.some((id) => id !== original);
  const isOperation = 'operation' in chosen.place;
  const swap = (at: number, step: -1 | 1) =>
    setIds(ids.with(at, ids[at + step]).with(at + step, ids[at]));

  const submit = () =>
    void act.run(async () => {
      const places = [
        chosen.place,
        ...chosen.others
          .filter((other) => also.includes(other.word))
          .map((other) => other.place),
      ];
      for (const place of places) await setFormUses(place, ids);
      await onSaved();
    });

  return (
    <SidePanel
      open
      heading={chosen.name}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={act.error}
      testId="office-form-use-panel"
    >
      <Form labels={{}} onValidSubmit={submit} style={brPanelStackStyle}>
        <div style={cfTightStackStyle}>
          <h3 style={cfHeadingStyle}>{t('c1fUsePanelForms')}</h3>
          {ids.length === 0 ? (
            <Note tone="warning" data-testid="office-form-use-none">
              {original === null && !isOperation
                ? t('c1fUsePanelNoneCancellation')
                : `${t('c1fUsePanelNone')} ${t('c1fUsePanelNoneWarning')}`}
            </Note>
          ) : (
            <ol style={cfListStyle} data-testid="office-form-use-list">
              {ids.map((id, at) => {
                const form = forms.find((f) => f.id === id);
                return (
                  <li key={id} style={ofChosenStyle} data-chosen-form={id}>
                    <div style={cfRowStyle}>
                      <strong>
                        <bdi>{nameOf(id)}</bdi>
                      </strong>
                      {form ? (
                        <Badge>{t(ORIGIN_WORD[form.origin])}</Badge>
                      ) : null}
                      {at === 0 && ids.length > 1 ? (
                        <Badge tone="brand">{t('c1fFirst')}</Badge>
                      ) : null}
                    </div>
                    <div style={cfRowStyle}>
                      {at === 0 ? null : (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => swap(at, -1)}
                          aria-label={t('c1fMoveUpOf', { الاسم: nameOf(id) })}
                        >
                          {t('c1fMoveUp')}
                        </Button>
                      )}
                      {at === ids.length - 1 ? null : (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => swap(at, 1)}
                          aria-label={t('c1fMoveDownOf', { الاسم: nameOf(id) })}
                        >
                          {t('c1fMoveDown')}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setIds(ids.toSpliced(at, 1))}
                        aria-label={t('c1fTakeOutOf', { الاسم: nameOf(id) })}
                      >
                        {t('c1fTakeOut')}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
        {addable.length === 0 ? (
          <p style={cfQuietStyle}>{t('c1fAddFormNone')}</p>
        ) : (
          <Field label={t('c1fAddForm')}>
            {(props) => (
              <Select
                {...props}
                value=""
                onChange={(e) => {
                  if (e.target.value) setIds([...ids, e.target.value]);
                }}
                data-testid="office-form-use-add"
              >
                <option value="">{t('m3Choose')}</option>
                {addable.map((form) => (
                  <option key={form.id} value={form.id}>
                    {form.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {off.length === 0 ? null : (
          <p style={cfQuietStyle}>
            {t('c1fNotSwitchedOn', {
              الأسماء: off.map((f) => `«${f.name}»`).join('، '),
            })}
          </p>
        )}
        {original !== null && hasOwn ? (
          <div style={cfTightStackStyle}>
            <h3 style={cfHeadingStyle}>{t('c1fWithDefault')}</h3>
            <StateButtons
              label={t('c1fWithDefault')}
              value={ids.includes(original) ? 'BESIDE' : 'REPLACES'}
              onChange={(next) =>
                setIds([
                  ...ids.filter((id) => id !== original),
                  ...(next === 'BESIDE' ? [original] : []),
                ])
              }
              options={[
                { value: 'REPLACES', label: t('c1fReplaces') },
                { value: 'BESIDE', label: t('c1fBeside') },
              ]}
              testId="office-form-use-beside"
            />
            <p style={cfQuietStyle}>
              {t(ids.includes(original) ? 'c1fBesideHint' : 'c1fReplacesHint')}
            </p>
          </div>
        ) : null}
        {original !== null && (hasOwn || ids.length === 0) ? (
          <div>
            <Button
              type="button"
              onClick={() => setIds([original])}
              data-testid="office-form-use-original"
            >
              {t('c1fBringDefault')}
            </Button>
          </div>
        ) : null}
        {chosen.others.length === 0 || ids.length === 0 ? null : (
          <fieldset style={ofPlainGroupStyle}>
            <legend style={cfHeadingStyle}>{t('c1fAlsoFor')}</legend>
            {chosen.others.map(({ word }) => (
              <CheckRow
                key={word}
                checked={also.includes(word)}
                onChange={(next) =>
                  setAlso(
                    next ? [...also, word] : also.filter((w) => w !== word),
                  )
                }
                testId="office-form-use-also"
              >
                {word}
              </CheckRow>
            ))}
          </fieldset>
        )}
        <PanelSubmit
          label={t('c1fUseSave')}
          busy={act.busy}
          testId="office-form-use-submit"
        />
      </Form>
    </SidePanel>
  );
}
