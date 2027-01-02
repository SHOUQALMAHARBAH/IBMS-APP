'use client';

import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { legalBasisWord } from '../../../lib/i18n/stored-value-words';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  CROSS_BORDER_LEGAL_BASES,
  createCrossBorderTransfer,
  listCrossBorderTransfers,
  type CrossBorderTransferRecord,
} from '../../../lib/pdpl/cross-border-transfer-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  ErrorState,
  Field,
  Select,
  TextInput,
  Form,
} from '../../../components/ui';
import {
  CountryField,
  countryInWords,
  useCustomerFormLists,
} from '../../../components/customer/CustomerFileInputs';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasAnyPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const ROLES = [
  'cross-border-transfer.approve',
];


/*
 * 🔴 §5 — THIS SCREEN IS A قائمة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * It opened on a wrapping `<form>` of raw `<label>`/`<input>` pairs with the register it exists to
 * show BELOW it — the shape decision 195 ruling 2 rules out: the data comes first and the create
 * form opens in a side panel.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 *
 * ⛔ NO STAGE STRIP. A register entry is a record of something decided, not a record moving through
 * a path, so `stages` is empty and the stage/days columns switch off by their labels being absent —
 * `Pipeline`'s own mechanism, and the call `/vendors` and `/prospects` already record.
 */
export default function CrossBorderTransfersPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canManage = hasAnyPermission(user, ROLES);

  const [records, setRecords] = useState<CrossBorderTransferRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  const [description, setDescription] = useState('');
  const [destinationCountry, setDestinationCountry] = useState('');
  const lists = useCustomerFormLists();
  const [legalBasis, setLegalBasis] = useState<string>(CROSS_BORDER_LEGAL_BASES[0]);
  const [evidenceRef, setEvidenceRef] = useState('');

  const load = useCallback(async () => {
    try {
      setRecords(await listCrossBorderTransfers());
      setLoadError(null);
    } catch (err) {
      setRecords(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'cbtRefusalAct', 'cross-border-transfer.approve')
          : actionErrorText(err, t, 'cbtLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'cbtActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    await run(async () => {
      await createCrossBorderTransfer({
        description: description.trim(),
        destinationCountry: destinationCountry.trim(),
        legalBasis,
        legalBasisEvidenceRef: evidenceRef.trim() || undefined,
      });
      setDescription('');
      setDestinationCountry('');
      setEvidenceRef('');
      setPanelOpen(false);
    });
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('cbtHeading')}
        description={t('cbtIntro')}
        createAction={
          /* ⛔ `null` where this reader may not approve a transfer. */
          canManage ? (
            <Button onClick={() => setPanelOpen(true)} data-new-transfer="">
              {t('cbtLogButton')}
            </Button>
          ) : null
        }
        above={actionError ? <ErrorState title={actionError} /> : null}
        list={{
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          columns: [
            t('cbtLegalBasisLabel'),
            t('cbtDescriptionLabel'),
            t('cbtColApprovedBy'),
            t('cbtColTransferredAt'),
          ],
          rows:
            records?.map((r) => ({
              id: r.id,
              name: countryInWords(lists, r.destinationCountry, language),
              cells: [
                /*
                 * 🔴 THE BASIS'S OWN WORD. This rendered the stored enum
                 * (`ADEQUACY_DECISION`, `EXPLICIT_CONSENT`…) at an Arabic reader while
                 * `ENUM_LABEL.CrossBorderLegalBasis` has carried both languages all along — and
                 * `/dpo-workspace` carried the identical raw render, which is why the lookup has
                 * ONE home.
                 */
                legalBasisWord(r.legalBasis, language),
                r.description,
                r.approvedByName ? (
                  <bdi key="by">{r.approvedByName}</bdi>
                ) : (
                  t('commonNameNotResolved')
                ),
                formatDate(r.transferredAt, language),
              ],
            })) ?? null,
          loadError,
          page: 0,
          pageSize: records?.length ?? 0,
          total: records?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('cbtColDestination'),
            empty: t('cbtNone'),
            stripLabel: t('cbtHeading'),
            terminalStripLabel: t('cbtHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('cbtLoading'),
          },
          panel: {
            open: panelOpen,
            heading: t('cbtLogButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <Form
                labels={{ evidenceRef: t('cbtEvidenceRefLabel'), legalBasis: t('cbtLegalBasisLabel'), destinationCountry: t('cbtDestinationLabel'), description: t('cbtDescriptionLabel') }}
                onValidSubmit={(ev) => void submit(ev)} style={panelFormStyle}>
                <Field label={t('cbtDescriptionLabel')} name="description" required>
                  {(p) => (
                    <TextInput
                      {...p}
                      name="description"
                      dir="auto"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      required
                    />
                  )}
                </Field>
                <CountryField
                  label={t('cbtDestinationLabel')}
                  name="destinationCountry"
                  lists={lists}
                  value={destinationCountry}
                  onChange={setDestinationCountry}
                  required
                  testId="destination-country-picker"
                />
                <Field label={t('cbtLegalBasisLabel')} name="legalBasis">
                  {(p) => (
                    <Select
                      {...p}
                      name="legalBasis"
                      value={legalBasis}
                      onChange={(e) => setLegalBasis(e.target.value)}
                    >
                      {CROSS_BORDER_LEGAL_BASES.map((b) => (
                        <option key={b} value={b}>
                          {t(ENUM_LABEL.CrossBorderLegalBasis[b])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label={t('cbtEvidenceRefLabel')} name="evidenceRef">
                  {(p) => (
                    <TextInput
                      {...p}
                      name="evidenceRef"
                      dir="auto"
                      value={evidenceRef}
                      onChange={(e) => setEvidenceRef(e.target.value)}
                    />
                  )}
                </Field>
                <Button type="submit" disabled={busy}>
                  {busy ? t('cbtSavingButton') : t('cbtLogButton')}
                </Button>
              </Form>
            ),
          },
          testId: 'cross-border-transfers',
        }}
      />
    </main>
  );
}

/** The panel's own column. One declaration, where the old screen had one per field. */
const panelFormStyle = {
  display: 'grid',
  gap: 'var(--space-3)',
} as const;
