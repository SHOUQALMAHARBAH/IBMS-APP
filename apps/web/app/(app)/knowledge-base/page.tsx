'use client';

import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  createKnowledgeBaseArticle,
  KB_CATEGORIES,
  listKnowledgeBaseArticles,
  updateKnowledgeBaseArticle,
  type KbCategory,
  type KnowledgeBaseArticle,
} from '../../../lib/supporting-operations/knowledge-base-article-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Badge,
  Button,
  Field,
  Form,
  FormCell,
  FormGrid,
  Note,
  PIPELINE_ALL_OPEN,
  Select,
  TextArea,
  TextInput,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { kbArticleDisplayTitle } from '../../../lib/i18n/names';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { useFieldErrors } from '../../../lib/i18n/use-field-errors';

/*
 * «قاعدة المعرفة» ON THE LIST TEMPLATE — owner decision 195 rulings 1, 2 and 6.
 *
 * Her walk: *«قاعدة المعرفة بدها تصميم ثاني كامل مع بيانات فيها حتى اشوف شكلها»* — a different
 * design entirely, with data in it. The data half is §4's seed; this is the design.
 *
 * ## 🔴 AND IT CARRIED TWO COLUMNS WITH THE SAME NAME
 *
 * The table drew `article.title` under `kbColTitle` and `article.titleAr` under a heading written
 * straight into the markup as «العنوان» — and measured, `kbColTitle`'s own Arabic value **is**
 * «العنوان». ⟶ An Arabic reader met two adjacent columns with the identical heading; an English
 * reader met «Title» beside an Arabic word nothing would translate. Neither could tell which was
 * which. ⚠️ And the second carried a bare em dash when an article had no Arabic title, which says
 * nothing about whether the value is absent, not applicable, or not yet decided.
 *
 * ⟶ ONE title column in the reader's own language (`kbArticleDisplayTitle`, the one-way fallback
 *   every sibling in `lib/i18n/names.ts` uses), and BOTH titles in the row's own panel with their
 *   own ratified labels — which is where the template puts a record's detail and where an editor
 *   checking whether the Arabic title exists actually works.
 */

/** The create panel's own key, so the one panel slot can hold either shape. */
const NEW = 'new';

export default function KnowledgeBasePage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [articles, setArticles] = useState<KnowledgeBaseArticle[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [category, setCategory] = useState<KbCategory>('product_knowledge');
  const [bodyEn, setBodyEn] = useState('');
  const [bodyAr, setBodyAr] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingTitleAr, setEditingTitleAr] = useState('');

  /*
   * The SERVER half of a field refusal — decisions 172 and 176. This screen used
   * `actionErrorText` for both writes, which `action-error.ts`'s own header calls the wrong tool
   * for a form: it returns ONE line for the whole act, so a nameable bad field reads «حدث خطأ ما».
   */
  const labels = useMemo(
    () => ({
      title: t('kbTitleEn'),
      titleAr: t('kbTitleAr'),
      category: t('kbColCategory'),
      bodyEn: t('kbBodyEn'),
      bodyAr: t('kbBodyArLabel'),
    }),
    [t],
  );
  const refusal = useFieldErrors(labels);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  const load = useCallback(async () => {
    try {
      setArticles(await listKnowledgeBaseArticles());
      setLoadError(null);
    } catch (err) {
      setArticles(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'kbRefusalAct', 'kb.publish')
          : actionErrorText(err, t, 'kbLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!user) return;
    // The async IIFE, not a bare `void load()` — `react-hooks/set-state-in-effect` refuses that.
    void (async () => {
      await load();
    })();
  }, [user, load]);

  async function onCreate(e: FormEvent): Promise<void> {
    e.preventDefault();
    refusal.clear();
    try {
      await createKnowledgeBaseArticle({
        title,
        titleAr: titleAr || undefined,
        category,
        bodyEn: bodyEn || undefined,
        bodyAr: bodyAr || undefined,
      });
      setTitle('');
      setTitleAr('');
      setBodyEn('');
      setBodyAr('');
      setPanel(null);
      await load();
    } catch (err) {
      refusal.capture(err, 'kbPublishError');
    }
  }

  async function saveEdit(id: string): Promise<void> {
    refusal.clear();
    try {
      await updateKnowledgeBaseArticle(id, {
        title: editingTitle,
        // Emptied means none (decision 144), not «leave what was there».
        titleAr: editingTitleAr.trim() || null,
      });
      setEditingId(null);
      setPanel(null);
      await load();
    } catch (err) {
      refusal.capture(err, 'kbUpdateError');
    }
  }

  if (isLoading || !user) return null;

  const rows =
    articles === null
      ? null
      : articles.map((article) => ({
          id: article.id,
          // ONE title, in the reader's language — see this file's header for the two-column defect.
          name: kbArticleDisplayTitle(article, language),
          cells: [formatDate(article.publishedAt, language)],
          /*
           * The CATEGORY is the stage column, because that is what a reader filters this register
           * by — an article does not move through states. ⛔ And no day count: «منذ» on a
           * published article would be a figure nobody asked for.
           */
          stage: <Badge tone="neutral">{t(ENUM_LABEL.KbCategory[article.category])}</Badge>,
          daysInStage: '',
          onOpen: () => {
            setEditingId(article.id);
            setEditingTitle(article.title);
            setEditingTitleAr(article.titleAr ?? '');
            setPanel(article.id);
          },
          action: (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditingId(article.id);
                setEditingTitle(article.title);
                setEditingTitleAr(article.titleAr ?? '');
                setPanel(article.id);
              }}
            >
              {t('commonEdit')}
            </Button>
          ),
        }));

  const editing = articles?.find((a) => a.id === editingId) ?? null;
  const showingRow = panel !== null && panel !== NEW && editing !== null;

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('kbHeading')}
        description={t('kbIntro')}
        createAction={
          /* 195/2 — the button names what it creates. «نشر مقالة جديدة», already shipped. */
          <Button onClick={() => setPanel(NEW)} data-new-article="">
            {t('kbPublishSection')}
          </Button>
        }
        list={{
          /* ⛔ No stage strip: an article register is not a path. `Pipeline` draws none for `[]`. */
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          columns: [t('kbColPublished')],
          rows,
          loadError,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('kbColTitle'),
            stage: t('kbColCategory'),
            daysInStage: '',
            action: t('commonActions'),
            /*
             * 🔴 NO `orderLegend` — IT WAS THIS SCREEN'S OWN INTRO, PRINTED A SECOND TIME.
             *
             * `description={t('kbIntro')}` renders it under the title and this slot rendered the
             * IDENTICAL sentence again below the table: two copies in one viewport, which is
             * decision 153 ruling 1. Found by looking at item 18's screenshot of this screen, and
             * swept rather than fixed once — `/information-assets` had it too, and `/claims` and
             * `/leads` are correct because their legends really are about ORDER.
             *
             * ⚠️ And it was never an order legend. Every shipped one says «الأقدم في مرحلته
             * أولاً» — a sentence about a STAGE — so a stage-less register given one makes a
             * false claim about its own order on top of the duplication.
             */
            empty: t('kbNone'),
            stripLabel: t('kbHeading'),
            terminalStripLabel: t('kbHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('kbLoading'),
          },
          panel: {
            open: panel !== null,
            heading: showingRow
              ? kbArticleDisplayTitle(editing, language)
              : t('kbPublishSection'),
            closeLabel: t('commonClose'),
            onClose: () => {
              setPanel(null);
              setEditingId(null);
            },
            children: showingRow ? (
              <Form
                labels={labels}
                serverError={refusal.fieldError}
                onValidSubmit={() => void saveEdit(editing.id)}
                data-edit-article=""
              >
                {refusal.banner ? <Note tone="warning">{refusal.banner}</Note> : null}
                {/*
                  BOTH TITLES, each under its own ratified label — which is what the two table
                  columns were trying and failing to do. An editor checking whether the Arabic
                  title exists reads it here, where the label says which is which.
                */}
                <FormGrid>
                  <Field label={t('kbTitleEn')} name="title" required>
                    {(p) => (
                      <TextInput
                        {...p}
                        name="title"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        required
                      />
                    )}
                  </Field>
                  {/*
                    🔴 OWNER DECISION 146 RULING 8 — «العنوان بالعربية (اختياري)», her words from
                    the annex §٩. ⚠️ AND «(اختياري)» IS HERS, which settles a question message 67's
                    own measurement got wrong: it reported the knowledge base as an inversion of
                    decision 151/3 (Arabic mandatory, English optional). Her ratified label says
                    the Arabic title here IS optional — so the DTO is right as it stands and
                    nothing is «fixed». ⟶ Therefore NOT `required` here.
                  */}
                  <Field label={t('kbTitleAr')} name="titleAr">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="titleAr"
                        dir="rtl"
                        value={editingTitleAr}
                        onChange={(e) => setEditingTitleAr(e.target.value)}
                      />
                    )}
                  </Field>
                </FormGrid>
                <Button type="submit" variant="primary">
                  {t('commonSave')}
                </Button>
              </Form>
            ) : (
              <Form
                labels={labels}
                serverError={refusal.fieldError}
                onValidSubmit={(e) => void onCreate(e)}
                data-create-article=""
              >
                {refusal.banner ? <Note tone="warning">{refusal.banner}</Note> : null}
                <FormGrid>
                  <Field label={t('kbTitleEn')} name="title" required>
                    {(p) => (
                      <TextInput
                        {...p}
                        name="title"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        required
                      />
                    )}
                  </Field>
                  {/* Decision 146 ruling 8 — optional, in her own ratified words. */}
                  <Field label={t('kbTitleAr')} name="titleAr">
                    {(p) => (
                      <TextInput
                        {...p}
                        name="titleAr"
                        dir="rtl"
                        value={titleAr}
                        onChange={(e) => setTitleAr(e.target.value)}
                      />
                    )}
                  </Field>
                  <Field label={t('kbColCategory')} name="category">
                    {(p) => (
                      <Select
                        {...p}
                        name="category"
                        value={category}
                        onChange={(e) => setCategory(e.target.value as KbCategory)}
                      >
                        {KB_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {t(ENUM_LABEL.KbCategory[c])}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <FormCell span={12}>
                  <Field label={t('kbBodyEn')} name="bodyEn">
                    {(p) => (
                      <TextArea
                        {...p}
                        name="bodyEn"
                        value={bodyEn}
                        onChange={(e) => setBodyEn(e.target.value)}
                        rows={4}
                      />
                    )}
                  </Field>
                  </FormCell>
                  {/* Decision 146 ruling 8 — «النص بالعربية (اختياري)», annex §٩. */}
                  <FormCell span={12}>
                  <Field label={t('kbBodyArLabel')} name="bodyAr">
                    {(p) => (
                      <TextArea
                        {...p}
                        name="bodyAr"
                        dir="rtl"
                        value={bodyAr}
                        onChange={(e) => setBodyAr(e.target.value)}
                        rows={4}
                      />
                    )}
                  </Field>
                  </FormCell>
                </FormGrid>
                <Button type="submit" variant="primary">
                  {t('kbPublishButton')}
                </Button>
              </Form>
            ),
          },
          testId: 'knowledge-base',
        }}
      />
    </main>
  );
}
