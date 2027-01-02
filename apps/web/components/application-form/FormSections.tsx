'use client';

import type { ReactNode } from 'react';
import type {
  FilledAnswer,
  FilledForm,
  FilledFormItem,
} from '../../lib/application-forms/application-forms-api';
import {
  columnsOf,
  linesOf,
  sectionOfBox,
  sectionsOf,
  setTable,
  typeBox,
  typeInLine,
  untypeBox,
  untypeInLine,
  type FormDraft,
  type OpenedAnswers,
  type TableLine,
} from '../../lib/application-forms/form-draft';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
} from '../claim/claim-follow.styles';
import { Badge, Button } from '../ui';
import {
  afBodyStyle,
  afBoxesStyle,
  afLabelStyle,
  afLayoutStyle,
  afNavButtonStyle,
  afNavStyle,
  afPaperTextStyle,
  afTableStyle,
  afWideBoxStyle,
} from './application-form.styles';
import { AnswerBox } from './AnswerBox';

export interface PaperActs {
  onAdd: (item: FilledFormItem) => void;
  onOpen: (item: FilledFormItem, answer: FilledAnswer) => void;
  onRemove: (item: FilledFormItem, answer: FilledAnswer) => void;
}

interface FillProps {
  form: FilledForm;
  draft: FormDraft;
  opened: OpenedAnswers;
  readOnly: boolean;
  showSource: boolean;
  onDraft: (step: (now: FormDraft) => FormDraft) => void;
  papers: PaperActs;
}

/** The paper, a section at a time: the sections beside it say where something is still missing. */
export function FormSections({
  sectionId,
  onSection,
  consents,
  ...fill
}: FillProps & {
  sectionId: string | null;
  onSection: (sectionId: string) => void;
  /** What stands under the consent text of the paper. */
  consents: ReactNode;
}) {
  const { t } = useLanguage();
  const sections = sectionsOf(fill.form.items);
  const at = Math.max(
    sections.findIndex((s) => s.sectionId === sectionId),
    0,
  );
  const open = sections[at];
  const missing = new Map<string | null, number>();
  for (const { boxes } of fill.form.missing)
    for (const { id } of boxes) {
      const section = sectionOfBox(fill.form.items, id);
      missing.set(section, (missing.get(section) ?? 0) + 1);
    }
  const withDeclaration = sections.filter((s) =>
    s.items.some((i) => i.kind === 'DECLARATION'),
  );
  const consentsStandIn = withDeclaration.at(-1) ?? sections.at(-1);
  if (open === undefined) return <>{consents}</>;
  const step = (to: number, label: string, testId: string) =>
    sections[to] ? (
      <Button
        variant="secondary"
        onClick={() => onSection(sections[to].sectionId)}
        data-testid={testId}
      >
        {label}
      </Button>
    ) : null;

  return (
    <div style={afLayoutStyle} data-testid="application-sections">
      <nav style={afNavStyle} aria-label={t('c1aSections')}>
        {sections.map((section) => {
          const left = missing.get(section.sectionId) ?? 0;
          return (
            <Button
              key={section.sectionId}
              variant="ghost"
              aria-current={section === open ? 'true' : undefined}
              style={afNavButtonStyle(section === open)}
              onClick={() => onSection(section.sectionId)}
              data-section={section.title ?? ''}
            >
              <span>{section.title ?? t('c1aSectionTop')}</span>
              {left > 0 ? (
                <Badge tone="warning">
                  {t('c1aSectionMissing', { العدد: left })}
                </Badge>
              ) : null}
            </Button>
          );
        })}
      </nav>
      <div style={afBodyStyle}>
        <section
          style={cfCardStyle}
          id="application-section"
          tabIndex={-1}
          data-testid="application-section"
        >
          <h2 style={cfHeadingStyle}>{open.title ?? t('c1aSectionTop')}</h2>
          <div style={afBoxesStyle}>
            {open.items.map((item) => (
              <PaperItem key={item.id} item={item} {...fill} />
            ))}
          </div>
        </section>
        {consentsStandIn === open ? consents : null}
        <div style={cfRowStyle}>
          {step(at - 1, t('c1aPrevious'), 'application-section-previous')}
          {step(at + 1, t('c1aNext'), 'application-section-next')}
        </div>
      </div>
    </div>
  );
}

function PaperItem({ item, ...fill }: FillProps & { item: FilledFormItem }) {
  const { t } = useLanguage();
  const { draft, onDraft, opened, form } = fill;
  switch (item.kind) {
    case 'TEXT':
    case 'DECLARATION':
      return <p style={afPaperTextStyle}>{item.label}</p>;
    case 'NOT_READ':
      return <p style={cfQuietStyle}>{t('c1aNotRead')}</p>;
    case 'SIGNATURE':
      return (
        <div data-signature="">
          <span style={afLabelStyle}>{item.label}</span>
          <p style={cfQuietStyle}>{t('c1aSignature')}</p>
        </div>
      );
    case 'ATTACHMENT':
      return <AttachmentBox item={item} {...fill} />;
    case 'GROUP':
      return <TableBox item={item} {...fill} />;
    case 'FIELD':
      return (
        <AnswerBox
          item={item}
          row={0}
          typed={draft.boxes[item.id]}
          opened={opened}
          // The system numbers it, and nobody writes another number on it.
          readOnly={fill.readOnly || item.meaning === 'application.number'}
          mayReplaceTop={form.mayOpenTopGrade}
          showSource={fill.showSource}
          onType={(value) =>
            onDraft((now) => typeBox(now, item, value, opened))
          }
          onKeep={() => onDraft((now) => untypeBox(now, item.id))}
        />
      );
    default:
      return null;
  }
}

let added = 0;
const newLine = (): TableLine => ({
  lineId: `added-${++added}`,
  from: null,
  typed: {},
});

/** A table of the paper, each line a card with its own boxes: as many lines as he needs. */
function TableBox({
  item,
  form,
  draft,
  opened,
  readOnly,
  showSource,
  onDraft,
}: FillProps & { item: FilledFormItem }) {
  const { t } = useLanguage();
  const columns = columnsOf(form.items, item.key);
  const lines = linesOf(draft, item.key, columns);
  const change = (step: (now: readonly TableLine[]) => readonly TableLine[]) =>
    onDraft((now) =>
      setTable(now, item.key, step(linesOf(now, item.key, columns))),
    );
  return (
    <div style={afTableStyle} data-box={item.id} data-box-key={item.key}>
      {lines.length === 0 ? (
        <p style={cfQuietStyle}>{t('c1aLinesNone')}</p>
      ) : null}
      {lines.map((line, i) => (
        <section key={line.lineId} style={cfCardStyle} data-line={i + 1}>
          <div style={cfRowStyle}>
            <strong>{t('c1aLine', { الرقم: i + 1 })}</strong>
            {readOnly ? null : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  change((now) => now.filter((l) => l.lineId !== line.lineId))
                }
                data-testid="application-line-remove"
              >
                {t('c1aLineRemove')}
              </Button>
            )}
          </div>
          <div style={afBoxesStyle}>
            {columns.map((column) => {
              const inLine = (step: (now: TableLine) => TableLine) =>
                change((now) =>
                  now.map((l) => (l.lineId === line.lineId ? step(l) : l)),
                );
              return (
                <AnswerBox
                  key={column.id}
                  item={column}
                  row={line.from}
                  typed={line.typed[column.id]}
                  opened={opened}
                  readOnly={readOnly}
                  mayReplaceTop={form.mayOpenTopGrade}
                  showSource={showSource}
                  onType={(value) =>
                    inLine((l) => typeInLine(l, column, value, opened))
                  }
                  onKeep={() => inLine((l) => untypeInLine(l, column.id))}
                />
              );
            })}
          </div>
        </section>
      ))}
      {readOnly ? null : (
        <span>
          <Button
            size="sm"
            onClick={() => change((now) => [...now, newLine()])}
            data-testid="application-line-add"
          >
            {t('c1aLineAdd')}
          </Button>
        </span>
      )}
    </div>
  );
}

/** A paper the form asks for: several may stand on one line of it. */
function AttachmentBox({
  item,
  readOnly,
  papers,
}: FillProps & { item: FilledFormItem }) {
  const { t } = useLanguage();
  return (
    <div style={afWideBoxStyle} data-box={item.id} data-box-key={item.key}>
      <span style={afLabelStyle}>{item.label}</span>
      {item.answers.length === 0 ? (
        <p style={cfQuietStyle}>{t('c1aPaperNone')}</p>
      ) : null}
      {item.answers.map((answer) => (
        <div key={answer.id} style={cfRowStyle} data-paper={answer.id}>
          <p style={cfLineStyle}>
            <bdi>{answer.fileName}</bdi>
          </p>
          {answer.sealed ? (
            <Badge tone="warning">{t('c1aTopGrade')}</Badge>
          ) : null}
          <Button size="sm" onClick={() => papers.onOpen(item, answer)}>
            {t('c1aPaperOpen')}
          </Button>
          {readOnly ? null : (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => papers.onRemove(item, answer)}
            >
              {t('c1aPaperRemove')}
            </Button>
          )}
        </div>
      ))}
      {readOnly ? null : (
        <span>
          <Button
            size="sm"
            onClick={() => papers.onAdd(item)}
            data-testid={`attach-${item.key}`}
          >
            {t('c1aPaperChoose')}
          </Button>
        </span>
      )}
    </div>
  );
}
