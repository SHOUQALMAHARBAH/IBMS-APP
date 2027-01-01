'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  attachToFilledForm,
  cancelFilledForm,
  correctFileFromForm,
  finishFilledForm,
  getFilledForm,
  openFilledFormPaper,
  openSignedFilledForm,
  openTopGradeAnswers,
  printFilledForm,
  removeFilledFormPaper,
  reopenFilledForm,
  saveFilledFormAnswers,
  shareFilledForm,
  signFilledForm,
  type FilledAnswer,
  type FilledForm,
  type FilledFormItem,
  type PaperWanted,
} from '../../lib/application-forms/application-forms-api';
import {
  afterSave,
  editsOf,
  EMPTY_DRAFT,
  openedAfterSave,
  openedAnswers,
  overNewest,
  sectionOfBox,
  type FormDraft,
  type OpenedAnswers,
} from '../../lib/application-forms/form-draft';
import { ApiError } from '../../lib/auth/api-client';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { saveBlob } from '../../lib/download-blob';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatList } from '../../lib/i18n/format';
import { initialsFrom } from '../../lib/i18n/initials';
import { useLanguage } from '../../lib/i18n/language-context';
import { nullableLegalDisplayName } from '../../lib/i18n/names';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import type { TranslationKey } from '../../lib/i18n/translations';
import { holdUnsavedPaper } from '../../lib/paper/unsaved-papers';
import { usePublishRecordTrail } from '../app/record-trail';
import {
  cfCardStyle,
  cfLineStyle,
  cfNextStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { useMoneyAct } from '../finance/money-act';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { RecordPage } from '../templates';
import { rwTextLinkStyle } from '../renewal/renewal-work.styles';
import {
  Badge,
  Button,
  ConfirmDialog,
  Note,
  SidePanel,
  SkeletonList,
} from '../ui';
import { afPushStyle, afSaveBarStyle } from './application-form.styles';
import { ConsentsBlock, SharesBlock } from './ConsentsAndShares';
import { FormSections } from './FormSections';
import {
  CorrectFilePanel,
  MissingPanel,
  PaperPanel,
  PrintPanel,
  ReasonPanel,
  SharePanel,
} from './record-panels';
import {
  applicationAddress,
  FILL_CODE,
  KIND_LABEL,
  mayReadApplications,
  STATE_LABEL,
  STATE_TONE,
} from './words';

type Panel =
  | { of: 'missing' | 'show-top' | 'print' | 'sign' | 'open-signed' }
  | { of: 'cancel' | 'correct' | 'share' }
  | { of: 'attach'; item: FilledFormItem }
  | { of: 'open-paper'; answer: FilledAnswer };
const HEADING: Record<Panel['of'], TranslationKey> = {
  missing: 'c1aMissing',
  'show-top': 'c1aTopOpenHeading',
  print: 'c1aPrintHeading',
  sign: 'c1aSign',
  'open-signed': 'c1aPaperTopHeading',
  cancel: 'c1aCancelHeading',
  correct: 'c1aCorrect',
  share: 'c1aShareHeading',
  attach: 'c1aPaperAdd',
  'open-paper': 'c1aPaperTopHeading',
};
type Asked =
  | { of: 'reopen' }
  | { of: 'remove-paper'; answer: FilledAnswer; label: string };

const TOP_GRADE = 'HIGHLY_CONFIDENTIAL';
/** The same question the api asks before it gives the signed copy. */
const signedIsTopGrade = (form: FilledForm) =>
  form.items.some(
    (i) =>
      (i.kind === 'FIELD' && i.grade === TOP_GRADE) ||
      i.answers.some((a) => a.sealed),
  );
const EXTENSION: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    '.docx',
};

export function ApplicationRecord({ id }: { id: string }) {
  const { t } = useLanguage();
  const fetcher = useCallback(() => getFilledForm(id), [id]);
  const { data, failed, reload } = useMoneyData(fetcher, 'c1aLoadError');
  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null)
    return <SkeletonList rows={6} label={t('commonLoading')} />;
  return <OpenApplication key={data.id} loaded={data} />;
}

function OpenApplication({ loaded }: { loaded: FilledForm }) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [form, setForm] = useState(loaded);
  const [draft, setDraft] = useState<FormDraft>(EMPTY_DRAFT);
  // Opened with a reason and held here alone: leaving the page is enough to close it.
  const [opened, setOpened] = useState<OpenedAnswers | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [jump, setJump] = useState<{ itemId: string } | null>(null);
  const act = useMoneyAct('c1aActFailed');
  const saving = useMoneyAct('c1aSaveFailed');

  const number = ltrIsolate(form.number);
  usePublishRecordTrail([{ label: t('c1aRecordName', { الرقم: number }) }]);

  const mayFill = hasPermission(user, FILL_CODE);
  const isDraft = form.state === 'DRAFT';
  const { paperOnly } = form.version;
  const writes = mayFill && isDraft && !paperOnly;
  const shown = opened ?? {};
  const edits = writes ? editsOf(form.items, draft, shown) : [];
  const dirty = edits.length > 0;
  const missing = form.missing.reduce((n, s) => n + s.boxes.length, 0);
  const sealed = form.items.some(
    (i) =>
      i.kind === 'FIELD' &&
      i.answers.some((a) => a.sealed && a.fileName === null),
  );
  const consentAddress = !hasPermission(user, 'consent.manage')
    ? null
    : hasPermission(user, 'customer.360-view.read')
      ? `/customers/${form.customer.id}?pane=consents`
      : `/consent?customerId=${form.customer.id}`;

  const open = (next: Panel) => {
    act.start();
    setPanel(next);
  };
  const close = () => {
    act.start();
    setPanel(null);
  };
  /** Another copy from the api: what is typed here and not saved stays over it. */
  const take = (next: FilledForm) => {
    setDraft((now) => overNewest(now, form.items, next.items));
    setForm(next);
  };
  /** An act of a panel that answers with the application itself. */
  const send = (step: () => Promise<FilledForm>, said: TranslationKey) =>
    void act.run(async () => {
      take(await step());
      setPanel(null);
      act.say(t(said));
    });
  const put = async (): Promise<FilledForm> => {
    if (!dirty) return form;
    const sent = draft;
    const next = await saveFilledFormAnswers(form.id, form.updatedAt, edits);
    setForm(next);
    setDraft((now) => afterSave(now, sent));
    setOpened((now) => now && openedAfterSave(next.items, sent, now));
    return next;
  };
  const goTo = (itemId: string) => {
    setPanel(null);
    setSectionId(sectionOfBox(form.items, itemId));
    setJump({ itemId });
  };
  const save = async (): Promise<boolean> => {
    let saved = false;
    await saving.run(async () => {
      try {
        await put();
      } catch (err) {
        const box = refusedBox(err, form.items);
        if (box) goTo(box.id);
        throw err;
      }
      saved = true;
      saving.say(t('c1aSaved'));
    });
    return saved;
  };
  const finish = () =>
    void saving.run(async () => {
      const now = await put();
      if (now.missing.length > 0) {
        setPanel({ of: 'missing' });
        act.setError(
          t('c1aDrNotWhole', {
            العدد: now.missing.reduce((n, s) => n + s.boxes.length, 0),
          }),
        );
        return;
      }
      setForm(await finishFilledForm(now.id));
      saving.say(t('c1aFinished'));
    });
  const takeNewest = () =>
    void saving.run(async () => {
      take(await getFilledForm(form.id));
      setOpened(null);
      saving.say(t('c1aNewestTaken'));
    });
  const download = (blob: Blob, name: string) =>
    saveBlob(blob, `${name}${EXTENSION[blob.type] ?? ''}`);
  const fileName = `${form.form.name} ${form.number.replace('/', '-')}`;

  useJumpToBox(jump);
  useAskBeforeLeaving(dirty, save, () => setDraft(EMPTY_DRAFT));

  const openPaper = (answer: FilledAnswer, reason?: string) =>
    act.run(async () => {
      download(
        await openFilledFormPaper(form.id, answer.id, reason),
        (answer.fileName ?? fileName).replace(/\.\w+$/u, ''),
      );
      setPanel(null);
    });
  const openSigned = (reason?: string) =>
    act.run(async () => {
      download(
        await openSignedFilledForm(form.id, reason),
        `${fileName} — ${t('c1aSignFile')}`,
      );
      setPanel(null);
    });
  const mayOpenTop = form.mayOpenTopGrade;
  const askTop = (next: Panel) => {
    if (mayOpenTop) return open(next);
    act.start();
    act.setError(
      permissionRefusal(t, 'c1aPaperTopAct', 'customer.disability.manage'),
    );
  };
  const print = (wanted: PaperWanted) =>
    void act.run(async () => {
      // The paper is made from what is saved, so what he typed is saved first.
      await put();
      download(await printFilledForm(form.id, wanted), fileName);
      setPanel(null);
      act.say(t('c1aDownloaded'));
    });
  const share = (insurerId: string, wanted: PaperWanted) =>
    void act.run(async () => {
      download(await shareFilledForm(form.id, insurerId, wanted), fileName);
      const next = await getFilledForm(form.id);
      take(next);
      setPanel(null);
      const to = next.shares.reduce((a, b) => (a.at > b.at ? a : b)).insurer;
      act.say(
        t('c1aShared', {
          الشركة: nullableLegalDisplayName(to, language) ?? '',
        }),
      );
    });

  const button = (
    key: string,
    label: string,
    onClick: () => void,
    variant: 'primary' | 'secondary' | 'danger' = 'secondary',
  ) => (
    <Button
      key={key}
      variant={variant}
      size={variant === 'primary' ? 'md' : 'sm'}
      onClick={onClick}
      data-testid={`application-${key}`}
    >
      {label}
    </Button>
  );
  const signButton = (variant?: 'primary') =>
    button('sign', t('c1aSign'), () => open({ of: 'sign' }), variant);
  const shareButton = (variant?: 'primary') =>
    button('share', t('c1aShare'), () => open({ of: 'share' }), variant);
  const primary = !mayFill
    ? null
    : isDraft && !paperOnly
      ? button('finish', t('c1aFinish'), finish, 'primary')
      : isDraft || form.state === 'COMPLETE'
        ? signButton('primary')
        : form.state === 'SIGNED'
          ? shareButton('primary')
          : null;

  const on = (at: string) => formatDate(at, language);
  const who = (name: string | null) => name ?? t('c1aNobody');

  return (
    <div style={cfStackStyle} data-testid="application-record">
      <OpenForUnsavedPaper
        onArrive={(address) => {
          if (!mayFill) return;
          if (address.get('sign')) return open({ of: 'sign' });
          const item = form.items.find((i) => i.id === address.get('attach'));
          if (item) open({ of: 'attach', item });
        }}
      />
      <RecordPage
        monogram={initialsFrom(form.customer.legalName)}
        name={t('c1aRecordName', { الرقم: number })}
        status={{
          label: t(STATE_LABEL[form.state]),
          tone: STATE_TONE[form.state],
        }}
        facts={[
          {
            label: t('c1aCustomer'),
            value: hasPermission(user, 'customer.360-view.read') ? (
              <Link
                href={`/customers/${form.customer.id}`}
                style={rwTextLinkStyle}
              >
                {form.customer.legalName}
              </Link>
            ) : (
              form.customer.legalName
            ),
          },
          { label: t('policiesLineLabel'), value: form.line.nameAr },
          {
            label: t('c1aColKind'),
            value: t(KIND_LABEL[form.applicationKind]),
          },
          {
            label: t('c1aColForm'),
            value:
              form.version.version === null
                ? form.form.name
                : t('c1aFormVersion', {
                    النموذج: form.form.name,
                    الرقم: String(form.version.version),
                  }),
          },
        ]}
        primaryAction={primary}
        moreActions={
          <>
            {mayReadApplications(user)
              ? button('print', t('c1aPrint'), () => open({ of: 'print' }))
              : null}
            {mayFill && form.state === 'COMPLETE' ? shareButton() : null}
            {form.signed
              ? button('open-signed', t('c1aSignedOpen'), () =>
                  signedIsTopGrade(form)
                    ? askTop({ of: 'open-signed' })
                    : void openSigned(),
                )
              : null}
            {mayFill && form.state === 'COMPLETE'
              ? button('reopen', t('c1aReopen'), () =>
                  setAsked({ of: 'reopen' }),
                )
              : null}
            {mayFill && (isDraft || form.state === 'COMPLETE')
              ? button('cancel', t('c1aCancel'), () => open({ of: 'cancel' }))
              : null}
          </>
        }
        journey={[]}
        journeyLabels={null}
        tabs={[]}
        activeTab={null}
        onSelectTab={() => undefined}
        tabStripLabel={t('c1aSections')}
      >
        <div style={cfStackStyle}>
          {act.error && panel === null ? (
            <div ref={intoView}>
              <Note
                tone="warning"
                role="alert"
                data-testid="application-refused"
              >
                {act.error}
              </Note>
            </div>
          ) : null}
          <History form={form} who={who} on={on} />
          {form.version.isInUse ? null : (
            <Note tone="info" data-testid="application-newer-form">
              {t('c1aNewerForm')}
            </Note>
          )}
          {writes &&
          form.corrections.length > 0 &&
          hasPermission(user, 'customer.update') ? (
            <section style={cfNextStyle} data-testid="application-corrections">
              <p style={cfLineStyle}>
                {t('c1aCorrectIntro', {
                  الخانات: formatList(
                    form.corrections.map((c) => c.label),
                    language,
                  ),
                })}
              </p>
              <span>
                <Button
                  size="sm"
                  disabled={dirty}
                  disabledReason={dirty ? t('c1aUnsaved') : undefined}
                  onClick={() => open({ of: 'correct' })}
                  data-testid="application-correct"
                >
                  {t('c1aCorrect')}
                </Button>
              </span>
            </section>
          ) : null}
          {sealed ? (
            <TopGradeNote
              form={form}
              opened={opened !== null}
              onShow={() => open({ of: 'show-top' })}
              onHide={() => setOpened(null)}
              mayFill={writes}
            />
          ) : null}
          {paperOnly ? (
            <>
              <section style={cfCardStyle} data-testid="application-paper-only">
                <p style={cfLineStyle}>{t('c1aPaperOnly')}</p>
              </section>
              <ConsentsBlock form={form} consentAddress={consentAddress} />
            </>
          ) : (
            <>
              <div style={cfRowStyle}>
                {writes && missing > 0
                  ? button(
                      'missing-open',
                      t('c1aMissingOpen', { العدد: missing }),
                      () => open({ of: 'missing' }),
                    )
                  : null}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-pressed={showSource}
                  onClick={() => setShowSource((now) => !now)}
                  data-testid="application-sources"
                >
                  {t(showSource ? 'c1aSourcesHide' : 'c1aSourcesShow')}
                </Button>
              </div>
              <FormSections
                form={form}
                draft={draft}
                opened={shown}
                readOnly={!writes}
                showSource={showSource}
                onDraft={setDraft}
                sectionId={sectionId}
                onSection={(next) => {
                  setSectionId(next);
                  setJump({ itemId: '' });
                }}
                papers={{
                  onAdd: (item) => open({ of: 'attach', item }),
                  onOpen: (_, answer) =>
                    answer.sealed
                      ? askTop({ of: 'open-paper', answer })
                      : void openPaper(answer),
                  onRemove: (item, answer) =>
                    setAsked({
                      of: 'remove-paper',
                      answer,
                      label: answer.fileName ?? item.label,
                    }),
                }}
                consents={
                  <ConsentsBlock form={form} consentAddress={consentAddress} />
                }
              />
            </>
          )}
          <SharesBlock shares={form.shares} />
          {writes ? (
            <div style={afSaveBarStyle} data-testid="application-save-bar">
              <Button
                variant="primary"
                loading={saving.busy}
                disabled={!dirty}
                disabledReason={dirty ? undefined : t('c1aAllSaved')}
                onClick={() => void save()}
                data-testid="application-save"
              >
                {t('c1aSave')}
              </Button>
              <span role="status">
                <Badge tone={dirty ? 'warning' : 'success'}>
                  {t(dirty ? 'c1aUnsaved' : 'c1aAllSaved')}
                </Badge>
              </span>
              {saving.error ? (
                <p
                  role="alert"
                  style={cfLineStyle}
                  data-testid="application-save-refused"
                >
                  {saving.error}
                </p>
              ) : null}
              {saving.asked.some((code) => NEEDS_NEWEST.includes(code)) ? (
                <span style={afPushStyle}>
                  {button('take-newest', t('c1aTakeNewest'), takeNewest)}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </RecordPage>

      <SidePanel
        open={panel !== null}
        heading={panel ? t(HEADING[panel.of]) : ''}
        closeLabel={t('commonClose')}
        onClose={close}
        error={act.error}
        testId="application-panel"
      >
        {panel === null ? null : panel.of === 'missing' ? (
          <MissingPanel form={form} onBox={goTo} />
        ) : panel.of === 'print' ? (
          <PrintPanel form={form} busy={act.busy} onSend={print} />
        ) : panel.of === 'share' ? (
          <SharePanel
            form={form}
            consentAddress={consentAddress}
            busy={act.busy}
            onSend={share}
          />
        ) : panel.of === 'correct' ? (
          <CorrectFilePanel
            form={form}
            busy={act.busy}
            onSend={(itemIds, reason) =>
              send(
                () => correctFileFromForm(form.id, itemIds, reason),
                'c1aCorrected',
              )
            }
          />
        ) : panel.of === 'attach' ? (
          <PaperPanel
            label={panel.item.label}
            submit="c1aPaperAdd"
            formAddress={`${applicationAddress(form.id)}?attach=${panel.item.id}`}
            busy={act.busy}
            onSend={(paperId) =>
              send(
                () => attachToFilledForm(form.id, panel.item.id, paperId),
                'c1aPaperAdded',
              )
            }
            testId="application-attach"
          />
        ) : panel.of === 'sign' ? (
          <PaperPanel
            label={t('c1aSignFile')}
            note="c1aSignNote"
            submit="c1aSign"
            formAddress={`${applicationAddress(form.id)}?sign=copy`}
            busy={act.busy}
            onSend={(paperId) =>
              send(() => signFilledForm(form.id, paperId), 'c1aSigned')
            }
            testId="application-signed"
          />
        ) : panel.of === 'cancel' ? (
          <ReasonPanel
            label="c1aCancelReason"
            intro="c1aCancelBody"
            submit="c1aCancel"
            busy={act.busy}
            onSend={(reason) =>
              send(async () => {
                const next = await cancelFilledForm(form.id, reason);
                setDraft(EMPTY_DRAFT);
                return next;
              }, 'c1aCancelled')
            }
            testId="application-cancel"
          />
        ) : (
          <ReasonPanel
            key={panel.of}
            label="c1aReason"
            hint="c1aReasonHint"
            submit="c1aReasonSubmit"
            busy={act.busy}
            onSend={(reason) => {
              if (panel.of === 'open-paper')
                return void openPaper(panel.answer, reason);
              if (panel.of === 'open-signed') return void openSigned(reason);
              void act.run(async () => {
                const { answers } = await openTopGradeAnswers(form.id, reason);
                setOpened(openedAnswers(answers));
                setPanel(null);
              });
            }}
            testId="application-top"
          />
        )}
      </SidePanel>
      <ConfirmDialog
        open={asked !== null}
        heading={t(
          asked?.of === 'remove-paper' ? 'c1aPaperRemoveHeading' : 'c1aReopen',
        )}
        body={
          asked?.of === 'remove-paper'
            ? t('c1aPaperRemoveBody', { الورقة: asked.label })
            : t('c1aReopenBody')
        }
        confirmLabel={t(
          asked?.of === 'remove-paper' ? 'c1aPaperRemove' : 'c1aReopen',
        )}
        cancelLabel={t('commonCancel')}
        tone={asked?.of === 'remove-paper' ? 'danger' : 'primary'}
        busy={act.busy}
        onCancel={() => setAsked(null)}
        onConfirm={() => {
          if (asked === null) return;
          void act
            .run(async () => {
              if (asked.of === 'remove-paper') {
                take(await removeFilledFormPaper(form.id, asked.answer.id));
                act.say(t('c1aPaperRemoved'));
              } else {
                take(await reopenFilledForm(form.id));
                act.say(t('c1aReopened'));
              }
            })
            .finally(() => setAsked(null));
        }}
        testId="application-confirm"
      />
      {act.toast}
      {saving.toast}
    </div>
  );
}

/** What was pressed may stand far below the sentence that answers it. */
const intoView = (el: HTMLElement | null) =>
  el?.scrollIntoView({ block: 'center' });

const NEEDS_NEWEST: readonly string[] = [
  'APPLICATION_CHANGED_MEANWHILE',
  'FORM_BOX_IS_NOT_OF_THIS_FORM',
];

/** The box a refusal names, so that he is taken to it. */
function refusedBox(
  err: unknown,
  items: readonly FilledFormItem[],
): FilledFormItem | undefined {
  if (!(err instanceof ApiError)) return undefined;
  const params = err.details?.params as Record<string, unknown> | undefined;
  const label = params?.['الخانة'];
  return items.find((i) => i.kind === 'FIELD' && i.label === label);
}

/** Brings a box, or the head of a section just opened, in front of him once it is drawn. */
function useJumpToBox(jump: { itemId: string } | null) {
  useEffect(() => {
    if (jump === null) return;
    const boxes = [
      ...document.querySelectorAll<HTMLElement>(`[data-box="${jump.itemId}"]`),
    ];
    const box =
      boxes.find((b) => b.dataset.empty !== undefined) ??
      boxes[0] ??
      document.getElementById('application-section');
    if (!box) return;
    const control = box.matches('[data-box]')
      ? box.querySelector<HTMLElement>('input, textarea, select, button')
      : box;
    control?.focus({ preventScroll: true });
    box.scrollIntoView({ block: box === control ? 'nearest' : 'center' });
  }, [jump]);
}

/** What is typed and not saved asks before the page is left, whichever way he leaves it. */
function useAskBeforeLeaving(
  dirty: boolean,
  save: () => Promise<boolean>,
  drop: () => void,
) {
  const now = useRef({ save, drop });
  useEffect(() => {
    now.current = { save, drop };
  });
  useEffect(() => {
    if (!dirty) return;
    return holdUnsavedPaper({
      paperId: 'application-answers',
      node: () => null,
      remove: async () => now.current.drop(),
      saveTyped: () => now.current.save(),
    });
  }, [dirty]);
}

/** Who made it, finished it, signed it or cancelled it, and what it was opened from. */
function History({
  form,
  who,
  on,
}: {
  form: FilledForm;
  who: (name: string | null) => string;
  on: (at: string) => string;
}) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const lines = [
    t('c1aMade', {
      الاسم: who(form.createdByName),
      التاريخ: on(form.createdAt),
    }),
    form.completedAt &&
      t('c1aFinishedLine', {
        الاسم: who(form.completedByName),
        التاريخ: on(form.completedAt),
      }),
    form.signed &&
      t('c1aSignedLine', {
        الاسم: who(form.signed.byName),
        التاريخ: on(form.signed.at),
      }),
    form.cancelled &&
      t('c1aCancelledLine', {
        الاسم: who(form.cancelled.byName),
        التاريخ: on(form.cancelled.at),
        السبب: form.cancelled.reason ?? t('c1aNoAnswer'),
      }),
  ].filter((line): line is string => Boolean(line));
  const from = [
    form.policy && hasPermission(user, 'policy.read')
      ? {
          href: `/policies/${form.policy.id}`,
          label:
            form.policy.policyNumber === null
              ? t('c1aOfPolicyNoNumber')
              : t('c1aOfPolicy', {
                  الرقم: ltrIsolate(form.policy.policyNumber),
                }),
        }
      : null,
    form.renewalCaseId && hasPermission(user, 'renewal.read')
      ? {
          href: `/renewal-cases/${form.renewalCaseId}`,
          label: t('c1aOfRenewal'),
        }
      : null,
    form.opportunityId && hasPermission(user, 'opportunity.read')
      ? {
          href: `/opportunities/${form.opportunityId}`,
          label: t('c1aOfOpportunity'),
        }
      : null,
  ].filter((link) => link !== null);
  return (
    <div style={cfTightStackStyle} data-testid="application-history">
      {lines.map((line) => (
        <p key={line} style={cfQuietStyle}>
          {line}
        </p>
      ))}
      {from.length === 0 ? null : (
        <span style={cfRowStyle}>
          {from.map((link) => (
            <Link key={link.href} href={link.href} style={rwTextLinkStyle}>
              {link.label}
            </Link>
          ))}
        </span>
      )}
    </div>
  );
}

/** Answers of the top grade: shown with a reason, or told plainly that they need their code. */
function TopGradeNote({
  form,
  opened,
  mayFill,
  onShow,
  onHide,
}: {
  form: FilledForm;
  opened: boolean;
  mayFill: boolean;
  onShow: () => void;
  onHide: () => void;
}) {
  const { t } = useLanguage();
  return (
    <section style={cfNextStyle} data-testid="application-top-grade">
      <p style={cfLineStyle}>
        {form.mayOpenTopGrade
          ? t(opened ? 'c1aTopShown' : 'c1aTopNote')
          : permissionRefusal(t, 'c1aTopOpenAct', 'customer.disability.manage')}
      </p>
      {mayFill && !form.mayOpenTopGrade ? (
        <p style={cfLineStyle}>{t('c1aTopMayFill')}</p>
      ) : null}
      {form.mayOpenTopGrade ? (
        <span>
          <Button
            size="sm"
            onClick={opened ? onHide : onShow}
            data-testid={
              opened ? 'application-top-hide' : 'application-top-show'
            }
          >
            {t(opened ? 'c1aTopHide' : 'c1aTopOpen')}
          </Button>
        </span>
      ) : null}
    </section>
  );
}
