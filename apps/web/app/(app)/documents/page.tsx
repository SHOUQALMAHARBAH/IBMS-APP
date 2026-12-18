'use client';

import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  createDocumentVersion,
  DATA_CLASSIFICATIONS,
  deleteDocument,
  downloadStoredDocument,
  getPolicyFileClassification,
  listDocuments,
  overrideDeletionLock,
  type DataClassification,
  type DocumentRecord,
  type PolicyFileClassificationSummary,
} from '../../../lib/supporting-operations/document-api';
import { ApiError } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
import {
  Button,
  Card,
  ErrorState,
  Field,
  FilterBar,
  Form,
  Select,
  SkeletonList,
  TextInput,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { DocumentRowActions } from '../../../components/document/DocumentRowActions';
import { stampStyle } from '../../../components/document/document.styles';
import { cardMetaStyle, pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionMayBeMissing, permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { NotifyClaimForm } from '../../../components/claim/NotifyClaimForm';
import { refusalSentence } from '../../../lib/i18n/field-error';

export default function DocumentsPage() {
  const { t, tPlural } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [policyId, setPolicyId] = useState('');
  const [documents, setDocuments] = useState<DocumentRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [versioningId, setVersioningId] = useState<string | null>(null);
  const [versionClassification, setVersionClassification] = useState<DataClassification>('CONFIDENTIAL');
  const [versionFileName, setVersionFileName] = useState('');
  const [versionStorageRef, setVersionStorageRef] = useState('');

  const [summaryPolicyId, setSummaryPolicyId] = useState('');
  const [summary, setSummary] = useState<PolicyFileClassificationSummary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  // IN FLIGHT, as its own fact. The block below used to render its loading line
  // whenever `summary` was null — which is the state before anybody has looked a
  // policy up at all — so «جارٍ التحميل…» stood under an empty field from the
  // moment the screen opened and never cleared. Her walk reported exactly that.
  const [summaryBusy, setSummaryBusy] = useState(false);

  const canOverrideDeletion = hasPermission(user, 'document.delete-override');
  /*
   * 🔴 WALK 41 — «اشعار بمطالبة لي ما نخليه مثل العملاء هيك زر و تنفتح شاشة من ع الجنب».
   *
   * ⛔ THE CONTROL IS ABSENT, NOT DISABLED, WITHOUT `claim.notify`. The documents list is read by
   * `document.read` and notifying a claim is a different act with a different holder — the
   * frontend directive's rule that a control a role cannot use does not exist on their screen.
   */
  const canNotifyClaim = hasPermission(user, 'claim.notify');
  /*
   * ⚠️ ONE PANEL SLOT, TWO SUBJECTS. `ListPage` takes a single `panel`, and a second one rendered
   * beside it would be two scrims and two Escape listeners over one screen — the stacking defect
   * the users pane records. ⟶ A mode, so only one can ever be open.
   */
  const [claimPanel, setClaimPanel] = useState(false);
  /*
   * THE POLICY THE CLAIM IS AGAINST. ⛔ Deliberately NOT the list's filter value: the filter is
   * «which policy's documents am I reading», and silently notifying a claim against whatever was
   * last looked up is how a claim lands on the wrong policy. It STARTS from the filter, because
   * that is almost always the right answer and retyping it is the complaint this row is about,
   * and the reader can change it before recording anything.
   */
  const [claimPolicyId, setClaimPolicyId] = useState('');

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  const load = useCallback(async (pid: string) => {
    try {
      setDocuments(await listDocuments({ policyId: pid }));
      setLoadError(null);
    } catch (err) {
      setDocuments(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'docRefusalAct', 'document.read')
          : actionErrorText(err, t, 'docLoadError'),
      );
    }
  }, [t]);

  /* ⚠️ NO `FormEvent`: `components/ui/Form.tsx` prevents the browser's own submit for every
   * submit now, so a handler taking an event only to prevent it is a handler the next caller
   * writes without one. */
  async function onLookup() {
    if (!policyId) return;
    await load(policyId);
  }

  /**
   * 🔴 OWNER DECISION 142 criterion 1 — read the stored file back and hand it over.
   *
   * The blob route carries the auth headers an `<a href>` cannot, which is why this is a fetch
   * and an object URL rather than a link — the same shape the certificate download on the policy
   * screen already uses. The URL is revoked immediately: it is a handle to memory, and leaking
   * one per click on a screen that lists a whole office's documents is a real leak.
   */
  async function onDownloadStored(doc: DocumentRecord) {
    const blob = await downloadStoredDocument(doc.id);
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = doc.fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function startVersion(doc: DocumentRecord) {
    setVersioningId(doc.id);
    setVersionClassification(doc.classification);
    setVersionFileName('');
    setVersionStorageRef('');
  }

  async function submitVersion(id: string) {
    setActionError(null);
    try {
      await createDocumentVersion(id, {
        classification: versionClassification,
        fileName: versionFileName,
        storageRef: versionStorageRef,
      });
      setVersioningId(null);
      await load(policyId);
    } catch (err) {
      setActionError(actionErrorText(err, t, 'docVersionError'));
    }
  }

  async function onUnlock(id: string) {
    setActionError(null);
    try {
      await overrideDeletionLock(id);
      await load(policyId);
    } catch (err) {
      setActionError(
        /*
         * OWNER DECISION 172. The fallback is a CALL returning a resolved sentence, so this takes
         * `refusalSentence` directly. ⚠️ And the ordering is unchanged: a 403 still reaches
         * `permissionMayBeMissing` — `refusalSentence` deliberately answers nothing for a 403,
         * because her #26 needs the ACT in Arabic and only the calling screen knows it.
         */
        refusalSentence(err, t) ??
          permissionMayBeMissing(t, 'docUnlockAct', 'document.delete-override'),
      );
    }
  }

  async function onDelete(id: string) {
    setActionError(null);
    try {
      await deleteDocument(id);
      await load(policyId);
    } catch (err) {
      setActionError(actionErrorText(err, t, 'docDeleteError'));
    }
  }

  async function onLookupSummary() {
    if (!summaryPolicyId) return;
    setSummaryError(null);
    setSummary(null);
    setSummaryBusy(true);
    try {
      setSummary(await getPolicyFileClassification(summaryPolicyId));
    } catch (err) {
      setSummaryError(
        err instanceof ApiError && err.status === 404
          ? t('docPolicyNotFound')
          : actionErrorText(err, t, 'docComputeError'),
      );
    } finally {
      setSummaryBusy(false);
    }
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1.
        *
        * ## 🔴 HER NOTE IS ABOUT WHAT THE SCREEN SHOWS BEFORE YOU ASK IT ANYTHING
        *
        * «عجيبة من عجايب الدنيا السبع فاضية فيها بس بحث» — and measured, that was exactly right:
        * `documents` starts `null`, every block below it was `{documents ? … : null}`, so the
        * screen opened as a `PageHeader` over one flex-row lookup and nothing else at all.
        *
        * ⟶ The lookup is the list's own filter line now, so the table frame, its column headings
        * and its empty state are on screen from the first paint — a reader can see WHAT they are
        * about to get before they have a policy to type.
        *
        * ⚠️ AND THE SECOND LOOKUP IS REPORTED RATHER THAN MERGED. The classification summary has
        * its OWN policy picker, so this screen asks the same question twice and the two answers
        * can be about different policies. Folding them into one is a behaviour change the template
        * does not require (195/1 licenses one where a template needs it), and the `/audit-trail`
        * precedent says two lookups is `SettingsPage`'s shape — but that screen's rows carry no
        * name and no acts, where these carry both. ⟶ Left as two, and said out loud.
        */}
      <ListPage
        title={t('docHeading')}
        description={t('docIntro')}
        /* ⛔ NO CREATE CONTROL: a document is written by the act that produces it — a policy
           issuance, an endorsement, a certificate — and never typed in here. A disabled «+ new»
           would say «you may not» to a reader who simply starts elsewhere. */
        createAction={
          /* ⛔ «+ إشعار بمطالبة» names its object — owner decision 195 ruling 2 — and the
             string already ships as this screen's own heading for the act. */
          canNotifyClaim ? (
            <Button
              variant="primary"
              onClick={() => {
                setClaimPolicyId(policyId);
                setVersioningId(null);
                setClaimPanel(true);
              }}
              data-notify-claim-open=""
            >
              {t('claimNotifyButton')}
            </Button>
          ) : null
        }
        above={actionError ? <ErrorState title={actionError} /> : null}
        list={{
          testId: 'documents',
          /* ⛔ NO STAGES: a document has no position anybody walks it along. Its version number
             and its deletion lock are facts, and they are columns. */
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('docColCategory'),
            t('docColClassification'),
            t('docColVersion'),
            t('docColDeletion'),
          ],
          rows:
          /*
           * 🔴 `null`, NOT `[]` — AND THAT WAS A FOUR-STATES DEFECT IN EVERY CONVERSION
           * THIS MESSAGE MADE. `Pipeline` renders `labels.busy` while `rows` is `null` and
           * the empty sentence when it is an empty ARRAY, so passing `[]` for a list that
           * has not arrived told the reader THERE ARE NONE — a false claim, and the
           * loading state the frontend directive requires, gone.
           *
           * ⚠️ Found by eslint naming `SkeletonList` as an unused import on `/complaints`:
           * the old render had a loading branch, the new one had quietly dropped it.
           */
            /* ⛔ `null` IS «still loading» TO `Pipeline`, and before a lookup nothing is
               loading — so the untouched screen gets an EMPTY list with its own sentence. */
            documents === null
              ? (policyId ? null : [])
              : documents.map((doc) => ({
                  id: doc.id,
                  name: doc.fileName,
                  /*
                   * 🔴 OWNER DECISION 128 + 136 §6 + 142 criterion 2 — THE STAMP, ON THE SCREEN
                   * THAT DISPLAYS THE CERTIFICATE, and it is the row's `meta` line now because
                   * `PipelineRow.name` is a `string` where `meta` is a `ReactNode`. ⛔ So it keeps
                   * its own style and its `data-renewal-stamp` hook rather than becoming plain
                   * text beside the file name.
                   *
                   * ⛔ It is NOT printed on the file. Decision 136(أ) rules the phrase never
                   * appears on paper the customer receives; it is a fact about the row, and this
                   * is the row's screen.
                   *
                   * AND IT SURVIVES THE NEW CERTIFICATE ARRIVING (criterion 2). Nothing here
                   * consults the licence's CURRENT state — the column was stamped at creation and
                   * no permission removes it, so a record issued in the gap still says so a year
                   * later, which is the question an inspector actually asks.
                   */
                  ...(doc.issuedUnderStudyLicenseId
                    ? {
                        meta: (
                          <span style={stampStyle} data-renewal-stamp="">
                            {t('rcRenewalStamp')}
                          </span>
                        ),
                      }
                    : {}),
                  cells: [
                    t(ENUM_LABEL.DocumentCategory[doc.category]),
                    t(ENUM_LABEL.DataClassification[doc.classification]),
                    doc.versionNumber,
                    doc.deletionLocked ? t('docLocked') : t('docUnlocked'),
                  ],
                  action: (
                    <DocumentRowActions
                      doc={doc}
                      versioningId={versioningId}
                      canOverrideDeletion={canOverrideDeletion}
                      onDownload={(d) => void onDownloadStored(d)}
                      onStartVersion={startVersion}
                      onUnlock={(id) => void onUnlock(id)}
                      onDelete={(id) => void onDelete(id)}
                    />
                  ),
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /documents?policyId=` returns the array. */
          page: 0,
          pageSize: documents?.length ?? 0,
          total: documents?.length ?? 0,
          onPageChange: () => undefined,
          filters: (
            <Form
              labels={{ policyId: t('docPolicyIdLabel') }}
              onValidSubmit={() => void onLookup()}
            >
              <FilterBar
                actions={
                  <Button type="submit" variant="primary">
                    {t('docLookUp')}
                  </Button>
                }
              >
                <EntitySearch
                  kind="policy"
                  name="policyId"
                  value={policyId}
                  onChange={setPolicyId}
                  label={t('docPolicyIdLabel')}
                  required
                />
              </FilterBar>
            </Form>
          ),
          panel: {
            open: versioningId !== null || claimPanel,
            heading: claimPanel ? t('claimNotifyButton') : t('docVersionHeading'),
            closeLabel: t('commonClose'),
            onClose: () => {
              setVersioningId(null);
              setClaimPanel(false);
            },
            children: claimPanel ? (
              <div data-notify-claim-panel="">
                {/*
                  🔴 THE POLICY IS CHOSEN HERE, AND THAT IS THE DIFFERENCE BETWEEN THIS MOUNT AND
                  THE OTHER TWO. `NotifyClaimForm` is already mounted on `/opportunities/[id]` and
                  `/policies/[id]`, where the policy IS the page. On a documents list there is no
                  policy in hand, so the panel asks for one first — and the form below it is the
                  same component, not a third copy of the eight fields.
                */}
                <EntitySearch
                  kind="policy"
                  name="claimPolicyId"
                  value={claimPolicyId}
                  onChange={setClaimPolicyId}
                  label={t('docPolicyIdLabel')}
                  required
                />
                {/* ⛔ NO NEW ARABIC FOR «pick a policy first». The panel opens on ONE required
                    field carrying its own label, which says what to do without a sentence —
                    and decision 180 ruling 1's amendment covers refusals and errors, not a hint
                    a labelled field already gives. */}
                {claimPolicyId ? (
                  <NotifyClaimForm
                    /*
                     * ⚠️ `issuanceComplete` IS TRUE BY NECESSITY AND THE API IS WHAT DECIDES.
                     * This screen holds no policy record — it holds an id the reader picked — so
                     * it cannot know. ⛔ Passing `false` would hide the form behind a claim this
                     * screen is not entitled to make; the server refuses an unissued policy by
                     * code, and `refusalSentence` is what turns that into her Arabic.
                     */
                    policy={{ id: claimPolicyId, issuanceComplete: true }}
                    canNotify={canNotifyClaim}
                    onDone={async () => {
                      setClaimPanel(false);
                    }}
                  />
                ) : null}
              </div>
            ) : versioningId === null ? null : (
                <Form
                  labels={{
                    fileName: t('docFileName'),
                    storageRef: t('docStorageReference'),
                    classification: t('docColClassification'),
                  }}
                  onValidSubmit={() => void submitVersion(versioningId)}
                  data-testid="document-version-form"
                >
                  <Field label={t('docFileName')} name="fileName">
                    {(fp) => (
                      <TextInput
                        {...fp}
                        name="fileName"
                        value={versionFileName}
                        onChange={(e) => setVersionFileName(e.target.value)}
                        required
                      />
                    )}
                  </Field>
                  <Field label={t('docStorageReference')} name="storageRef">
                    {(fp) => (
                      <TextInput
                        {...fp}
                        name="storageRef"
                        value={versionStorageRef}
                        onChange={(e) => setVersionStorageRef(e.target.value)}
                        required
                      />
                    )}
                  </Field>
                  <Field label={t('docColClassification')} name="classification">
                    {(fp) => (
                      <Select
                        {...fp}
                        name="classification"
                        value={versionClassification}
                        onChange={(e) =>
                          setVersionClassification(e.target.value as DataClassification)
                        }
                      >
                        {DATA_CLASSIFICATIONS.map((c) => (
                          <option key={c} value={c}>
                            {t(ENUM_LABEL.DataClassification[c])}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Button type="submit" variant="primary">
                    {t('docSaveVersionButton')}
                  </Button>
                </Form>
              ),
          },
          labels: {
            name: t('docColFile'),
            /* ⛔ NO `stage` AND NO `daysInStage` — see `stages` above. */
            /* `commonActions` — a shipped, ratified heading (180/1 says to USE one before
                 writing a second). */
            action: t('commonActions'),
            /* 🔴 TWO EMPTY STATES, NOT ONE — see `docChoosePolicyFirst`. «Nothing is recorded
               for this policy» is false before a policy is chosen, and the screen used to say
               neither: it drew skeleton rows for ever. */
            empty: policyId && documents !== null ? t('docNone') : t('docChoosePolicyFirst'),
            stripLabel: t('docHeading'),
            terminalStripLabel: t('docHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('docLoading'),
          },
        }}
      />

      {/*
        * THE SECOND LOOKUP, BELOW THE LIST AND IN A CARD OF ITS OWN.
        *
        * ⚠️ It keeps its own `<h2>`, because nothing else on the screen names it and it is a
        * different question from the table above — the same call `/regulatory-compliance` records
        * for its three registers.
        *
        * 🔴 AND ITS INTRO WAS FADED WITH `opacity: 0.75` — the one sentence saying what this
        * lookup is for, made the least legible thing in the block. It is at the declared
        * `--ink-secondary` now, through `Hint`, which is the primitive for exactly this line.
        */}
      <Card data-testid="document-classification">
        {/* ⚠️ THE HEADING IS A SIBLING OF THE FORM, NOT INSIDE IT. It shipped inside the
            `<form>`, which is where this block's spec scoped itself from — `form` filtered by
            `has: heading`. A heading names the whole block (itself, the sentence under it and
            the control), so it belongs beside the form; ⟶ the scope is a TEST ID on the card
            now, which is what that spec actually means and what a restructure cannot move. */}
        <h2>{t('docPolicyClassification')}</h2>
        <Form
          labels={{ summaryPolicyId: t('docPolicyIdLabel') }}
          onValidSubmit={() => void onLookupSummary()}
        >
          <p style={cardMetaStyle}>{t('docClassificationSummaryIntro')}</p>
          <EntitySearch
            kind="policy"
            name="summaryPolicyId"
            value={summaryPolicyId}
            onChange={setSummaryPolicyId}
            label={t('docPolicyIdLabel')}
            required
          />
          <Button type="submit" variant="primary" loading={summaryBusy}>
            {t('docComputeButton')}
          </Button>
          {summaryError ? <ErrorState title={summaryError} /> : null}
          {summary ? (
            <p>
              {tPlural('docsDocumentCount', summary.documentCount)}{' '}
              {t('docsHighestClassification')}{' '}
              <strong>
                {summary.highestClassification ?? t('docsClassificationNone')}
              </strong>
            </p>
          ) : null}
          {/* ONLY while a lookup is actually running.

              This was `) : loadError ? null : (<Loading/>)`, which is wrong twice: it rendered
              whenever `summary` was null — including before anybody had looked anything up — and
              it guarded on `loadError`, which belongs to the DOCUMENT LIST above and not to this
              lookup, whose error is `summaryError`. So the screen said it was loading from the
              moment it opened, for ever. Nothing is rendered before a lookup: the field's own
              label and the paragraph above it already say what to do, and an invented prompt
              would be a sentence nobody decided. */}
          {summaryBusy ? <SkeletonList rows={4} label={t('docLoading')} /> : null}
        </Form>
      </Card>
    </main>
  );
}
