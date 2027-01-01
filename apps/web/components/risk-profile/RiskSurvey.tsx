'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ASSET_TYPES,
  addAsset,
  deleteAsset,
  getRiskProfile,
  updateAsset,
  type Asset,
  type AssetInput,
  type AssetType,
  type RiskProfileWithSurvey,
} from '../../lib/risk-profile/risk-profile-api';
import { ApiError, isPermissionRefused } from '../../lib/auth/api-client';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  ActForm,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  FormCell,
  FormGrid,
  Select,
  SkeletonList,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
} from '../ui';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { SidePanel } from '../ui/SidePanel';
import {
  assetActionsStyle,
  summaryFigureLabelStyle,
  summaryFigureValueStyle,
  summaryGridStyle,
} from './risk-profile.styles';
import { paneActionsStyle } from '../customer/customer.styles';

// Module scope has no translator, so this maps to label KEYS and each
// consumer resolves them.
const TYPE_LABEL_KEY: Record<AssetType, TranslationKey> = {
  building: 'rsTypeBuilding',
  equipment: 'rsTypePlant',
  stock: 'rsTypeStock',
  vehicle: 'rsTypeFleet',
  other: 'rsTypeOther',
};

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={summaryFigureLabelStyle}>{label}</div>
      <div style={summaryFigureValueStyle}>{value}</div>
    </div>
  );
}

export function RiskSurvey({
  riskProfileId,
  canEdit,
  onLoaded,
}: {
  riskProfileId: string;
  canEdit: boolean;
  /** Lets the parent screen show the site label / customer once it's known. */
  onLoaded?: (profile: RiskProfileWithSurvey) => void;
}) {
  const { t, language } = useLanguage();
  const [profile, setProfile] = useState<RiskProfileWithSurvey | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** `null` closed, `'new'` adding, an asset while that asset is corrected. */
  const [editing, setEditing] = useState<Asset | 'new' | null>(null);
  const [removing, setRemoving] = useState<Asset | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await getRiskProfile(riskProfileId);
      setProfile(result);
      setLoadError(null);
      onLoaded?.(result);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err) ||
          (err instanceof ApiError && err.status === 404)
          ? t('rsNotFound')
          : actionErrorText(err, t, 'rsLoadError'),
      );
    }
  }, [riskProfileId, onLoaded, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  function open(target: Asset | 'new') {
    setOutcome(null);
    setRemoveError(null);
    setEditing(target);
  }

  async function handleRemove(asset: Asset) {
    setBusy(true);
    setRemoveError(null);
    try {
      await deleteAsset(riskProfileId, asset.id);
      setOutcome(t('m3AssetRemoved'));
      await load();
    } catch (err) {
      setRemoveError(actionErrorText(err, t, 'rsRemoveError'));
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  }

  if (loadError) return <ErrorState title={loadError} />;
  if (!profile) return <SkeletonList rows={3} label={t('rsLoading')} />;

  const { assets, sumInsured } = profile;
  const money = (value: string | null) =>
    value === null ? '—' : formatMoney(value, language);
  const months = (count: number | null) =>
    count === null ? '—' : t('m3AssetMonths', { count });

  return (
    <>
      <Card title={t('rsDerivedSi')}>
        <div style={summaryGridStyle}>
          <Figure
            label={t('rsTotal')}
            value={money(sumInsured.totalSumInsured)}
          />
          <Figure
            label={t('rsProperty')}
            value={money(sumInsured.propertySumInsured)}
          />
          <Figure
            label={t('rsBusinessInterruption')}
            value={money(sumInsured.businessInterruptionSumInsured)}
          />
          <Figure
            label={t('rsIndemnityPeriod')}
            value={months(sumInsured.indemnityPeriodMonths)}
          />
          <Figure
            label={t('rsFleetVehicles')}
            value={String(sumInsured.fleetVehicleCount)}
          />
        </div>
      </Card>

      <Card title={t('rsAssetSurvey')}>
        <p>{t('rsSurveyIntro')}</p>
        {canEdit ? (
          <div style={paneActionsStyle}>
            <Button
              variant="primary"
              data-testid="asset-new"
              onClick={() => open('new')}
            >
              {t('rsAddButton')}
            </Button>
          </div>
        ) : null}
        {outcome ? (
          <p role="status" data-testid="asset-outcome">
            {outcome}
          </p>
        ) : null}
        {removeError ? <ErrorState title={removeError} /> : null}
        {assets.length === 0 ? (
          <EmptyState title={t('rpNoAssetsYet')} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t('rsColType')}</Th>
                <Th>{t('rsColDescription')}</Th>
                <Th>{t('rsColDeclaredValue')}</Th>
                <Th>{t('rsColAnnualGrossProfit')}</Th>
                <Th>{t('rsColIndemnityMonths')}</Th>
                <Th>{t('rsColFleet')}</Th>
                {canEdit ? <Th>{t('rdColAction')}</Th> : null}
              </tr>
            </thead>
            <tbody>
              {assets.map((asset) => {
                const type = t(TYPE_LABEL_KEY[asset.assetType]);
                return (
                  <Tr key={asset.id} data-asset={asset.id}>
                    <Td>{type}</Td>
                    <Td>
                      {asset.description ? <bdi>{asset.description}</bdi> : '—'}
                    </Td>
                    <Td>{money(asset.declaredValue)}</Td>
                    <Td>{money(asset.annualGrossProfit)}</Td>
                    <Td>{asset.indemnityPeriodMonths ?? '—'}</Td>
                    <Td>{asset.fleetVehicleCount ?? '—'}</Td>
                    {canEdit ? (
                      <Td>
                        <div style={assetActionsStyle}>
                          <Button
                            size="sm"
                            data-testid={`asset-edit-${asset.id}`}
                            aria-label={t('m3AssetEditAria', { type })}
                            onClick={() => open(asset)}
                          >
                            {t('m3AssetEdit')}
                          </Button>
                          <Button
                            size="sm"
                            data-testid={`asset-remove-${asset.id}`}
                            aria-label={t('rsRemoveAssetAria', { type })}
                            onClick={() => {
                              setOutcome(null);
                              setRemoving(asset);
                            }}
                          >
                            {t('rsRemoveAssetButton')}
                          </Button>
                        </div>
                      </Td>
                    ) : null}
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      {editing ? (
        <AssetPanel
          key={editing === 'new' ? 'new' : editing.id}
          riskProfileId={riskProfileId}
          asset={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setOutcome(t(editing === 'new' ? 'm3AssetAdded' : 'm3AssetEdited'));
            setEditing(null);
            await load();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        heading={t('commonConfirmHeading')}
        body={t('m3AssetRemoveBody')}
        confirmLabel={t('rsRemoveAssetButton')}
        cancelLabel={t('commonCancel')}
        busy={busy}
        testId="asset-remove-confirm"
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) void handleRemove(removing);
        }}
      />
    </>
  );
}

/** One form adds an asset and corrects one: the api replaces every field of it. */
function AssetPanel({
  riskProfileId,
  asset,
  onClose,
  onSaved,
}: {
  riskProfileId: string;
  asset: Asset | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const { t } = useLanguage();
  const text = (value: string | number | null | undefined) =>
    value === null || value === undefined ? '' : String(value);
  const [assetType, setAssetType] = useState<AssetType>(
    asset?.assetType ?? 'building',
  );
  const [description, setDescription] = useState(text(asset?.description));
  const [declaredValue, setDeclaredValue] = useState(
    text(asset?.declaredValue),
  );
  const [annualGrossProfit, setAnnualGrossProfit] = useState(
    text(asset?.annualGrossProfit),
  );
  const [indemnityPeriodMonths, setIndemnityPeriodMonths] = useState(
    text(asset?.indemnityPeriodMonths),
  );
  const [fleetVehicleCount, setFleetVehicleCount] = useState(
    text(asset?.fleetVehicleCount),
  );
  const [busy, setBusy] = useState(false);
  const labels = {
    assetType: t('rpAssetType'),
    description: t('rpAssetDescription'),
    declaredValue: t('rpDeclaredValue'),
    annualGrossProfit: t('rpAnnualGrossProfit'),
    indemnityPeriodMonths: t('rpIndemnityPeriod'),
    fleetVehicleCount: t('rpVehicleCount'),
  };
  const errors = useFieldErrors(labels);
  const isVehicle = assetType === 'vehicle';
  const profit = annualGrossProfit.trim();

  async function save() {
    setBusy(true);
    errors.clear();
    const input: AssetInput = isVehicle
      ? { assetType, fleetVehicleCount: Number(fleetVehicleCount) }
      : {
          assetType,
          declaredValue: declaredValue.trim() || undefined,
          annualGrossProfit: profit || undefined,
          indemnityPeriodMonths:
            profit && indemnityPeriodMonths
              ? Number(indemnityPeriodMonths)
              : undefined,
        };
    input.description = description.trim() || undefined;
    try {
      await (asset
        ? updateAsset(riskProfileId, asset.id, input)
        : addAsset(riskProfileId, input));
      await onSaved();
    } catch (err) {
      errors.capture(err, asset ? 'm3AssetEditError' : 'rsAddError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel
      open
      heading={t(asset ? 'm3AssetEditHeading' : 'rsAddButton')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={errors.banner}
      testId="asset-panel"
    >
      <ActForm
        labels={labels}
        onValidSubmit={save}
        submitLabel={t(asset ? 'm3AssetSave' : 'rsAddButton')}
        busyLabel={t('commonSaving')}
        busy={busy}
        serverError={errors.fieldError}
        variant="primary"
        submitTestId="asset-save"
      >
        <FormGrid>
          <FormCell span={6}>
            <Field label={labels.assetType} name="assetType" required>
              {(fp) => (
                <Select
                  {...fp}
                  name="assetType"
                  value={assetType}
                  onChange={(e) => setAssetType(e.target.value as AssetType)}
                >
                  {ASSET_TYPES.map((at) => (
                    <option key={at} value={at}>
                      {t(TYPE_LABEL_KEY[at])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </FormCell>
          <FormCell span={6}>
            <Field
              label={labels.description}
              name="description"
              error={errors.fieldError('description')}
            >
              {(fp) => (
                <TextInput
                  {...fp}
                  name="description"
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              )}
            </Field>
          </FormCell>
          {isVehicle ? (
            <FormCell span={6}>
              <Field
                label={labels.fleetVehicleCount}
                name="fleetVehicleCount"
                required
                error={errors.fieldError('fleetVehicleCount')}
              >
                {(fp) => (
                  <TextInput
                    {...fp}
                    name="fleetVehicleCount"
                    type="number"
                    min={1}
                    required
                    value={fleetVehicleCount}
                    onChange={(e) => setFleetVehicleCount(e.target.value)}
                  />
                )}
              </Field>
            </FormCell>
          ) : (
            <>
              <FormCell span={6}>
                <Field
                  label={labels.declaredValue}
                  name="declaredValue"
                  hint={t('m3AssetValueHint')}
                  required={!profit}
                  error={errors.fieldError('declaredValue')}
                >
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="declaredValue"
                      inputMode="decimal"
                      placeholder={t('rsValuePlaceholder')}
                      required={!profit}
                      value={declaredValue}
                      onChange={(e) => setDeclaredValue(e.target.value)}
                    />
                  )}
                </Field>
              </FormCell>
              <FormCell span={6}>
                <Field
                  label={labels.annualGrossProfit}
                  name="annualGrossProfit"
                  hint={t('rsBiBasis')}
                  error={errors.fieldError('annualGrossProfit')}
                >
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="annualGrossProfit"
                      inputMode="decimal"
                      value={annualGrossProfit}
                      onChange={(e) => setAnnualGrossProfit(e.target.value)}
                    />
                  )}
                </Field>
              </FormCell>
              <FormCell span={6}>
                <Field
                  label={labels.indemnityPeriodMonths}
                  name="indemnityPeriodMonths"
                  hint={t('m3AssetMonthsHint')}
                  error={errors.fieldError('indemnityPeriodMonths')}
                >
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="indemnityPeriodMonths"
                      type="number"
                      min={1}
                      max={60}
                      disabled={!profit}
                      value={profit ? indemnityPeriodMonths : ''}
                      onChange={(e) => setIndemnityPeriodMonths(e.target.value)}
                    />
                  )}
                </Field>
              </FormCell>
            </>
          )}
        </FormGrid>
      </ActForm>
    </SidePanel>
  );
}
