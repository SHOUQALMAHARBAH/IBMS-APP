'use client';

import Link from 'next/link';
import { useCallback, useState, type ReactNode } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasAnyPermission, hasPermission } from '../../lib/auth/permissions';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatNumber, formatWholeDay } from '../../lib/i18n/format';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import { lineDisplayName } from '../../lib/i18n/names';
import {
  drawSample,
  getSamples,
  type Sample,
  type SampledCustomer,
  type SampleItem,
  type SampleKind,
  type SampleThing,
} from '../../lib/privacy-program/privacy-rounds-api';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { useAct } from '../employee/staff-form';
import { rrFiguresStyle } from '../regulatory-returns/regulatory-returns.styles';
import {
  FigureBox,
  LoadFailed,
  percentText,
  useTabData,
} from '../regulatory-returns/shared';
import { osArticleStyle, osNoteLinkStyle } from '../staff/office-staff.styles';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Note,
  SkeletonList,
} from '../ui';
import { Pagination } from '../ui/Pagination';
import { CheckPanel } from './CheckPanel';
import { roundsRefusal } from './rounds-refusal';
import {
  FORM_KIND_WORD,
  RESULT_TONE,
  RESULT_WORD,
  TRANSFER_CHANNEL_WORD,
  TRANSFER_KIND_WORD,
} from './rounds-words';

const WORDS = {
  APPLICATION_FORMS: {
    about: 'c1rFormsAbout',
    question: 'c1rFormsQuestion',
    none: 'c1rSampleNoneForms',
  },
  DATA_SHARES: {
    about: 'c1rSharesAbout',
    question: 'c1rSharesQuestion',
    none: 'c1rSampleNoneShares',
  },
} as const;

const SHARING_CODES = ['data-sharing.request', 'data-sharing.approve'] as const;

/** The samples of one kind: what waits to be checked first, and how much of a year was without a fault. */
export function SamplesTab({ kind }: { kind: SampleKind }) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const words = WORDS[kind];
  const [page, setPage] = useState(0);
  const fetcher = useCallback(() => getSamples(kind, page), [kind, page]);
  const { data, error, busy, reload } = useTabData(fetcher, roundsRefusal);
  const draw = useAct('c1rDrawError');
  const [checking, setChecking] = useState<SampleItem | null>(null);

  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="samples-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={6} label={t('commonLoading')} />;
  }

  const day = (iso: string | null) =>
    iso === null ? t('commonEmptyField') : formatWholeDay(iso, language);
  const person = (name: string | null) => name ?? t('commonEmptyField');
  const customer = (sampled: SampledCustomer | null) =>
    sampled === null
      ? t('commonEmptyField')
      : (sampled.name ??
        t('drDsrCustomerNumber', {
          الرقم: ltrIsolate(String(sampled.number)),
        }));
  const checked = data.year.clean + data.year.faults;

  const link = (href: string, label: string) => (
    <Link href={href} style={osNoteLinkStyle}>
      {label}
    </Link>
  );

  /** What was picked: its name, what the checker needs to know of it, and the way to it. */
  function about(thing: SampleThing | null): {
    title: string;
    lines: string[];
    open: ReactNode;
  } {
    if (thing === null) {
      return { title: t('commonEmptyField'), lines: [], open: null };
    }
    if (thing.type === 'FORM') {
      return {
        title: t('c1rFormLine', {
          النموذج: thing.name,
          الرقم: thing.number,
        }),
        lines: [
          [
            thing.applicationKind && t(FORM_KIND_WORD[thing.applicationKind]),
            thing.line &&
              lineDisplayName(
                {
                  insuranceLine: thing.line.nameEn,
                  insuranceLineAr: thing.line.nameAr,
                },
                language,
              ),
          ]
            .filter(Boolean)
            .join(language === 'AR' ? '، ' : ', '),
          t('c1rAboutCustomer', { العميل: customer(thing.customer) }),
          t('c1rAboutBy', {
            الاسم: person(thing.by),
            التاريخ: day(thing.day),
          }),
        ],
        open: link(
          `/insurance-applications/forms/${thing.id}`,
          t('c1rOpenForm'),
        ),
      };
    }
    if (thing.type === 'TRANSFER') {
      return {
        title: t(TRANSFER_KIND_WORD[thing.kind], {
          الشركة: thing.insurerName,
        }),
        lines: [
          t('c1rAboutChannel', {
            الوسيلة: t(TRANSFER_CHANNEL_WORD[thing.channel]),
          }),
          t('c1rAboutCustomer', { العميل: customer(thing.customer) }),
          t('c1rAboutSentBy', {
            الاسم: person(thing.by),
            التاريخ: day(thing.day),
          }),
        ],
        open: hasPermission(user, 'data-transfer.read')
          ? link('/data-transfers', t('c1rOpenTransfers'))
          : null,
      };
    }
    return {
      title: thing.description,
      lines: [
        t('c1rAboutChannel', {
          الوسيلة: t(ENUM_LABEL.DataSharingChannel[thing.channel]),
        }),
        t('c1rAboutClass', {
          التصنيف: t(ENUM_LABEL.DataClassification[thing.classification]),
        }),
        ...(thing.vendorName
          ? [t('c1rShareTo', { الجهة: thing.vendorName })]
          : []),
        t('c1rAboutAskedBy', {
          الاسم: person(thing.by),
          التاريخ: day(thing.day),
        }),
      ],
      open: hasAnyPermission(user, SHARING_CODES)
        ? link('/data-sharing-approvals', t('c1rOpenSharing'))
        : null,
    };
  }

  const row = (item: SampleItem) => {
    const { title, lines, open } = about(item.thing);
    return (
      <li key={item.id} style={cfListRowStyle} data-sample-item={item.id}>
        <div style={cfTightStackStyle}>
          <div style={cfRowStyle}>
            <strong>
              <bdi>{title}</bdi>
            </strong>
            {item.result === null ? null : (
              <Badge tone={RESULT_TONE[item.result]}>
                {t(RESULT_WORD[item.result])}
              </Badge>
            )}
          </div>
          {lines.filter(Boolean).map((line) => (
            <span key={line} style={cfQuietStyle}>
              {line}
            </span>
          ))}
          {item.note === null ? null : <bdi>{item.note}</bdi>}
          {item.result === null ? null : (
            <span style={cfQuietStyle}>
              {t('c1rCheckedBy', {
                الاسم: person(item.checkedBy),
                التاريخ: day(item.checkedOn),
              })}
            </span>
          )}
        </div>
        <div style={cfRowStyle}>
          {open}
          {item.result === null ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setChecking(item)}
              data-testid={`sample-check-${item.id}`}
            >
              {t('c1rCheck')}
            </Button>
          ) : null}
        </div>
      </li>
    );
  };

  const card = (sample: Sample) => (
    <li key={sample.id} style={cfCardStyle} data-sample={sample.id}>
      <div style={cfRowStyle}>
        <h3 style={cfHeadingStyle}>
          {t('c1rSampleOf', {
            من: day(sample.periodStart),
            إلى: day(sample.periodEnd),
          })}
        </h3>
        {sample.items.length === 0 ? null : (
          <span style={cfQuietStyle}>
            {t('c1rSamplePicked', {
              العدد: formatNumber(sample.items.length, language),
              المجموع: formatNumber(sample.outOf, language),
            })}
          </span>
        )}
      </div>
      {sample.items.length === 0 ? (
        <p style={cfLineStyle}>{t(words.none)}</p>
      ) : (
        <ul style={cfListStyle}>{sample.items.map(row)}</ul>
      )}
    </li>
  );

  const drawButton = data.mayDraw ? (
    <Button
      variant="primary"
      loading={draw.busy}
      onClick={() =>
        void draw.run(async () => {
          await drawSample(kind);
          setPage(0);
          await reload();
        })
      }
      data-testid="sample-draw"
    >
      {t('c1rDrawNow')}
    </Button>
  ) : null;

  return (
    <div style={cfStackStyle}>
      <dl style={rrFiguresStyle}>
        <FigureBox term={t('c1rFigureWaiting')} testId="sample-waiting">
          {formatNumber(data.waiting, language)}
        </FigureBox>
        <FigureBox term={t('c1rFigureClean')} testId="sample-clean">
          {checked === 0
            ? t('c1rNothingChecked')
            : percentText(
                Math.round((data.year.clean * 100) / checked),
                language,
              )}
        </FigureBox>
        <FigureBox term={t('c1rFigureFaults')} testId="sample-faults">
          {formatNumber(data.year.faults, language)}
        </FigureBox>
        <FigureBox term={t('c1rFigureNext')} testId="sample-next">
          {data.nextOn === null
            ? t('c1rStateNoPeriod')
            : formatWholeDay(data.nextOn, language)}
        </FigureBox>
      </dl>

      <div style={cfTightStackStyle}>
        <p style={cfLineStyle}>
          {t(words.about, { العدد: formatNumber(data.size, language) })}
        </p>
        <span style={cfQuietStyle}>{t('c1rQuestionFrom')}</span>
        <blockquote style={osArticleStyle} data-testid="sample-question">
          {t(words.question)}
        </blockquote>
      </div>

      {data.hasPeriod ? null : (
        <Note tone="neutral" data-testid="sample-no-period">
          {t('c1rNoPeriod')}{' '}
          {hasPermission(user, 'sla.policy.read')
            ? link('/sla-policies', t('c1rOpenDurations'))
            : null}
        </Note>
      )}
      {draw.error ? (
        <ErrorState title={draw.error} data-testid="sample-draw-error" />
      ) : null}

      {data.items.length === 0 ? (
        <EmptyState
          title={t('c1rSamplesEmpty')}
          description={data.mayDraw ? t('c1rSamplesEmptyNext') : undefined}
          action={drawButton}
          data-testid="samples-empty"
        />
      ) : (
        <>
          {drawButton ? <div>{drawButton}</div> : null}
          <ul style={cfListStyle}>{data.items.map(card)}</ul>
          <Pagination
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
            onPageChange={setPage}
            busy={busy}
          />
        </>
      )}

      {checking ? (
        <CheckPanel
          item={checking}
          kind={kind}
          title={about(checking.thing).title}
          onClose={() => setChecking(null)}
          onSaved={() => {
            setChecking(null);
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}
