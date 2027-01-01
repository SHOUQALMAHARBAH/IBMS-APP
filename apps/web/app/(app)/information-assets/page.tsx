'use client';

import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  ASSET_TYPES,
  createInformationAsset,
  DATA_CLASSIFICATIONS,
  listInformationAssets,
  updateInformationAsset,
  type AssetType,
  type DataClassification,
  type InformationAsset,
} from '../../../lib/supporting-operations/information-asset-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Badge,
  Button,
  ConfirmButton,
  Field,
  Form,
  FormGrid,
  KeyValue,
  Note,
  PIPELINE_ALL_OPEN,
  Select,
  TextInput,
} from '../../../components/ui';
import { cfStackStyle } from '../../../components/claim/claim-follow.styles';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';

/*
 * «أصول المعلومات» ON THE LIST TEMPLATE — owner decision 195 rulings 1, 2 and 6.
 *
 * ## THE THREE THINGS HER WALK FOUND ON THIS ONE SCREEN
 *
 *     *«شاشة الاصول المعلوماتية لشو شو فايدتها لاني مش عارفة استعملها الاسم لمين و شو هاي و لما
 *     حاولت اسجل اصل طلعلي "حدث خطأ ما- حاول مرة أخرى"»*
 *
 *   1. She could not tell what the screen is for, or whose the «الاسم» field is.
 *   2. Recording an asset answered «حدث خطأ ما — حاول مرة أخرى».
 *   3. (Measured, not reported) the create form was the first thing on the page, above the data —
 *      `check:form-first-viewport` names this screen.
 *
 * ## 🔴 (2) WAS NOT A MYSTERY — `action-error.ts` PREDICTS IT BY NAME
 *
 * `ownerUserId` is `@IsUUID()` on the DTO, and the owner picker started empty. Submitting without
 * choosing anybody therefore sent `ownerUserId: ''`, the api refused it as a field failure, and
 * this screen worded that refusal with `actionErrorText` — whose own header says:
 *
 *   > ⛔ A FORM USES `useFieldErrors`, NOT THIS. … A form calling this would show «حدث خطأ ما»
 *   > over three perfectly nameable bad fields.
 *
 * ⟶ So the generic sentence she read was the documented consequence of using the wrong tool, and
 *   the right one already existed. MEASURED across the tree while fixing it: **81 files with a
 *   form call `actionErrorText`** against **12** using `useFieldErrors`.
 *
 * ⟶ And now the refusal never needs to leave the browser at all: `Form` (decision 172 #3) checks
 *   the controls before the request and renders «اختر المالك من القائمة.» under the picker.
 *   `actionErrorText` is kept for the LIST read, which is exactly what it is for — one line for an
 *   act with no fields of its own.
 *
 * ## ⛔ NO NEW ARABIC
 *
 * Every word here already shipped. The owner-field label was `iassetOwnerUserId`
 * («معرّف المستخدم المالك») — a label naming a COLUMN AND an internal id, which decision 21
 * forbids and which is half of «الاسم لمين». It reads `iassetColOwner` («المالك») now, the word
 * the table column beside it already uses: one key, two readers, nothing invented.
 */

/** The create panel's own key, so the one panel slot can hold either shape. */
const NEW = 'new';

export default function InformationAssetsPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [assets, setAssets] = useState<InformationAsset[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState<AssetType>('customer_data');
  const [ownerUserId, setOwnerUserId] = useState('');
  const [classification, setClassification] = useState<DataClassification>('CONFIDENTIAL');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  /*
   * The SERVER half — decisions 172 and 176. ⚠️ It is not redundant beside `Form`: the browser can
   * only know a box is empty or malformed, while the api refuses things only it knows. Both halves
   * key on the DTO property name, so one `Field name=` renders whichever applies.
   */
  const labels = useMemo(
    () => ({
      name: t('iassetColName'),
      assetType: t('iassetColType'),
      ownerUserId: t('iassetColOwner'),
      classification: t('iassetColClassification'),
    }),
    [t],
  );
  const refusal = useFieldErrors(labels);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const load = useCallback(async () => {
    try {
      setAssets(await listInformationAssets());
      setLoadError(null);
    } catch (err) {
      setAssets(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'iassetRefusalAct', 'information-asset.manage')
          : actionErrorText(err, t, 'iassetLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!user) return;
    /*
     * ⚠️ THE ASYNC IIFE IS NOT CEREMONY. `react-hooks/set-state-in-effect` refuses a bare
     * `void load()` here by name — it reads the synchronous call as setState in an effect body —
     * and this wrapper is the shape the rest of this codebase already uses for the same reason.
     */
    void (async () => {
      await load();
    })();
  }, [user, load]);

  async function onCreate(e: FormEvent): Promise<void> {
    e.preventDefault();
    // At the TOP of the submit, never in `finally` — `useFieldErrors`' own instruction.
    refusal.clear();
    try {
      await createInformationAsset({ name, assetType, ownerUserId, classification });
      setName('');
      setOwnerUserId('');
      setPanel(null);
      await load();
    } catch (err) {
      refusal.capture(err, 'iassetCreateError');
    }
  }

  async function saveEdit(id: string): Promise<void> {
    refusal.clear();
    try {
      await updateInformationAsset(id, { name: editingName });
      setPanel(null);
      setEditingId(null);
      await load();
    } catch (err) {
      refusal.capture(err, 'iassetUpdateError');
    }
  }

  async function moveToInventory(id: string): Promise<void> {
    refusal.clear();
    try {
      await updateInformationAsset(id, { holdsPersonalData: true });
      setPanel(null);
      setEditingId(null);
      await load();
    } catch (err) {
      refusal.capture(err, 'iassetUpdateError');
    }
  }

  if (isLoading || !user) return null;

  const rows =
    assets === null
      ? null
      : assets.map((asset) => ({
          id: asset.id,
          name: asset.name,
          cells: [
            /*
             * 🔴 THE TYPE WAS RENDERING ITS RAW ENUM — `customer_data` at an Arabic reader, while
             * the create form's own `<select>` four lines down already translated the identical
             * values through `ENUM_LABEL.InformationAssetType`. Fixed under decision 195 ruling 6.
             */
            t(ENUM_LABEL.InformationAssetType[asset.assetType]),
            <Badge key="c" tone="neutral">
              {t(ENUM_LABEL.DataClassification[asset.classification])}
            </Badge>,
            asset.ownerName ? <bdi key="o">{asset.ownerName}</bdi> : t('commonNameNotResolved'),
          ],
          /*
           * 🔴 NO `stage` AND NO `daysInStage` — AND WHAT WAS HERE IS THE DEFECT THE SCREENSHOT
           * FOUND (message 72 item 15, owner decision 199).
           *
           * This row used to carry `stage: <Badge>{t('iassetColType')}</Badge>` under a comment
           * saying «every row reports the one stage». What that actually rendered was the COLUMN
           * LABEL «النوع» as a badge VALUE on every row — beside a column already headed «النوع»
           * and already holding the worded type. So the register had two columns with the same
           * heading, and one of them said the same word on every line.
           *
           * ⚠️ NOTHING COULD HAVE CAUGHT IT. The cells are correct, the headings are correct
           * individually, and the badge renders a real dictionary key — it is only looking at the
           * screen that shows one column repeating a label down the page. Decision 199 is exactly
           * this: a green gate is not done, and a green gate was never the question.
           *
           * ⟶ Omitting the pair is the documented mechanism — `Pipeline` switches the whole stage
           * column off when its LABEL is absent, which is the call `/prospects` already records.
           * ⛔ Inventing a «منذ» figure for a record that does not move would be a measured claim
           * about nothing.
           */
          /*
           * 🔴 THE ROW OPENS ITS DETAIL BESIDE IT — decision 195 ruling 2, and it is also the fix
           * for a regression this conversion introduced. The rename used to be an `<input>` swapped
           * into the name CELL; `PipelineRow.name` is a `string`, so moving to the template left
           * «إعادة التسمية» setting state with nothing to type into. ⟶ The rename lives in the
           * row's own panel now, which is where the template puts a row's detail anyway, and
           * `Pipeline` deliberately has ONE panel slot so two cannot be open at once.
           */
          onOpen: () => {
            setEditingId(asset.id);
            setEditingName(asset.name);
            setPanel(asset.id);
          },
          action: (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditingId(asset.id);
                setEditingName(asset.name);
                setPanel(asset.id);
              }}
            >
              {t('commonRename')}
            </Button>
          ),
        }));

  const editing = assets?.find((a) => a.id === editingId) ?? null;
  const showingRow = panel !== null && panel !== NEW && editing !== null;

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('iassetHeading')}
        description={t('iassetIntro')}
        createAction={
          /* 195/2 — the button NAMES what it creates. «تسجيل أصل معلومات جديد», already shipped. */
          <Button onClick={() => setPanel(NEW)} data-new-asset="">
            {t('iassetCreateHeading')}
          </Button>
        }
        list={{
          /* ⛔ No stage strip: this is a register, not a path. `Pipeline` draws none for `[]`. */
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          columns: [t('iassetColType'), t('iassetColClassification'), t('iassetColOwner')],
          rows,
          loadError,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('iassetColName'),
            /*
             * ⛔ NO `stage`, NO `daysInStage` AND NO `orderLegend` — see the row note above.
             *
             * 🔴 THE LEGEND WAS `t('iassetIntro')`, SO THE SCREEN'S INTRO SENTENCE WAS PRINTED
             * TWICE IN ONE VIEWPORT: once as `ListPage.description` under the title and again
             * under the table. Decision 153 ruling 1, found by looking at the picture.
             *
             * ⚠️ And it was never an order legend. Every shipped one says «الأقدم في مرحلته
             * أولاً» — a sentence about a STAGE — so a stage-less register given one makes a
             * false claim about its own order on top of the duplication.
             */
            action: t('commonActions'),
            empty: t('iassetNone'),
            stripLabel: t('iassetHeading'),
            terminalStripLabel: t('iassetHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('iassetLoading'),
          },
          panel: {
            open: panel !== null,
            heading: showingRow ? editing.name : t('iassetCreateHeading'),
            closeLabel: t('commonClose'),
            onClose: () => {
              setPanel(null);
              setEditingId(null);
            },
            children: showingRow ? (
              <div style={cfStackStyle}>
              <Form
                labels={labels}
                serverError={refusal.fieldError}
                onValidSubmit={() => void saveEdit(editing.id)}
                data-rename-asset=""
              >
                {refusal.banner ? <Note tone="warning">{refusal.banner}</Note> : null}
                <FormGrid>
                  <Field label={t('iassetColName')} name="name" required>
                    {(p) => (
                      <TextInput
                        {...p}
                        name="name"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        required
                      />
                    )}
                  </Field>
                </FormGrid>
                {/*
                  The facts a reader needs to recognise which asset they are renaming, read-only —
                  the type and the classification are not editable through this route and a control
                  that refused would be worse than none (182 ruling 6).
                */}
                <KeyValue
                  rows={[
                    {
                      term: t('iassetColType'),
                      value: t(ENUM_LABEL.InformationAssetType[editing.assetType]),
                    },
                    {
                      term: t('iassetColClassification'),
                      value: t(ENUM_LABEL.DataClassification[editing.classification]),
                    },
                    {
                      term: t('iassetColOwner'),
                      value: editing.ownerName ?? t('commonNameNotResolved'),
                    },
                  ]}
                />
                <Button type="submit" variant="primary">
                  {t('commonSave')}
                </Button>
              </Form>
              <Note tone="info">
                {t('c1vMoveWhy')}{' '}
                <ConfirmButton
                  triggerLabel={t('c1vMove')}
                  heading={t('c1vMoveConfirm')}
                  body={t('c1vMoveBody')}
                  confirmLabel={t('c1vMoveYes')}
                  cancelLabel={t('commonCancel')}
                  tone="primary"
                  variant="secondary"
                  size="sm"
                  testId="asset-to-inventory"
                  onConfirm={() => moveToInventory(editing.id)}
                />
              </Note>
              </div>
            ) : (
              <Form
                labels={labels}
                serverError={refusal.fieldError}
                onValidSubmit={(e) => void onCreate(e)}
                data-create-asset=""
              >
                {refusal.banner ? <Note tone="warning">{refusal.banner}</Note> : null}
                <FormGrid>
                  <Field label={t('iassetColName')} name="name" required>
                    {(p) => (
                      <TextInput
                        {...p}
                        name="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                      />
                    )}
                  </Field>
                  <Field label={t('iassetColType')} name="assetType">
                    {(p) => (
                      <Select
                        {...p}
                        name="assetType"
                        value={assetType}
                        onChange={(e) => setAssetType(e.target.value as AssetType)}
                      >
                        {ASSET_TYPES.map((opt) => (
                          <option key={opt} value={opt}>
                            {t(ENUM_LABEL.InformationAssetType[opt])}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  {/*
                   * ⚠️ `name` ON THE PICKER IS WHAT MAKES ITS REFUSAL REACHABLE. Without it the
                   * control is invisible to `nativeFieldErrors`, which keys on `name` — and this
                   * is THE field whose emptiness produced «حدث خطأ ما».
                   */}
                  <EntitySearch
                    kind="user"
                    name="ownerUserId"
                    value={ownerUserId}
                    onChange={setOwnerUserId}
                    label={t('iassetColOwner')}
                    required
                  />
                  <Field label={t('iassetColClassification')} name="classification">
                    {(p) => (
                      <Select
                        {...p}
                        name="classification"
                        value={classification}
                        onChange={(e) => setClassification(e.target.value as DataClassification)}
                      >
                        {DATA_CLASSIFICATIONS.map((c) => (
                          <option key={c} value={c}>
                            {t(ENUM_LABEL.DataClassification[c])}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </FormGrid>
                <Button type="submit" variant="primary">
                  {t('iassetSubmitButton')}
                </Button>
              </Form>
            ),
          },
          testId: 'information-assets',
        }}
      />
    </main>
  );
}
