'use client';

import { useCallback, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  APPLICATION_KIND_WORD,
  OPERATION_WORD,
} from '../../lib/office-form/form-words';
import {
  getFormUses,
  type FormPurpose,
  type FormUses,
  type UseCell,
  type UseLine,
} from '../../lib/office-form/office-form-api';
import {
  cfHeadingStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Note,
  SkeletonList,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
} from '../ui';
import { normalizeForSearch } from '../ui/PickList';
import {
  ofCellQuietStyle,
  ofCellStyle,
  ofLineNameStyle,
  ofSearchStyle,
} from './office-form.styles';
import { UsePanel, type ChosenPlace } from './UsePanel';

const KINDS = ['NEW', 'RENEWAL', 'CHANGE', 'CANCELLATION'] as const;
const lineKey = (line: UseLine): string =>
  line.insuranceLineId ?? line.officeInsuranceLineId ?? line.nameAr;

/** Which form is offered where: one table for the kinds of insurance, one list for the privacy operations. */
export function UsesBoard({ purpose }: { purpose: FormPurpose }) {
  const { t } = useLanguage();
  const fetcher = useCallback(() => getFormUses(), []);
  const { data, failed, reload } = useMoneyData(fetcher, 'c1fLoadError');
  const [chosen, setChosen] = useState<ChosenPlace | null>(null);
  const [search, setSearch] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const inHand = useSearchParams().get('form');

  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null)
    return <SkeletonList rows={6} label={t('commonLoading')} />;

  const toTie = data.forms.find(
    (f) => f.id === inHand && f.purpose === purpose && f.activeVersionId,
  );
  const open = (place: ChosenPlace) => {
    setSaved(null);
    setChosen(place);
  };

  return (
    <div style={cfStackStyle} data-testid={`office-form-uses-${purpose}`}>
      {toTie ? (
        <Note data-testid="office-form-in-hand">
          {t(purpose === 'APPLICATION' ? 'c1fUseFor' : 'c1fUseForOperation', {
            الاسم: toTie.name,
          })}
        </Note>
      ) : (
        <p style={cfQuietStyle}>
          {t(purpose === 'APPLICATION' ? 'c1fUsesIntro' : 'c1fOperationsIntro')}
        </p>
      )}
      {saved ? (
        <Note role="status" data-testid="office-form-use-saved">
          {saved}
        </Note>
      ) : null}
      {purpose === 'APPLICATION' ? (
        <LinesTable
          uses={data}
          search={search}
          onSearch={setSearch}
          onOpen={open}
        />
      ) : (
        <Table data-pipeline-table="">
          <thead>
            <tr>
              <Th>{t('c1fTabOperations')}</Th>
              <Th>{t('c1fWhose')}</Th>
            </tr>
          </thead>
          <tbody>
            {data.operations.map((cell) => {
              const name = t(OPERATION_WORD[cell.operation]);
              return (
                <Tr key={cell.operation} data-operation={cell.operation}>
                  <Td>{name}</Td>
                  <Td>
                    <CellButton
                      uses={data}
                      cell={cell}
                      label={t('c1fCellOpen', {
                        النوع: t('c1fPurposeOperation'),
                        الطلب: name,
                      })}
                      onOpen={() =>
                        open({
                          name,
                          cell,
                          place: { operation: cell.operation },
                          others: [],
                        })
                      }
                    />
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}
      {chosen === null ? null : (
        <UsePanel
          // A panel is filled once, from the place that was pressed.
          key={chosen.name}
          chosen={chosen}
          // A scan has no box to fill, and an operation's paper is filled from its record.
          forms={data.forms.filter(
            (f) =>
              f.purpose === purpose &&
              !(purpose === 'OPERATION' && f.paperOnly),
          )}
          toTie={toTie?.id ?? null}
          onClose={() => setChosen(null)}
          onSaved={async () => {
            setSaved(t('c1fUseSaved', { المكان: chosen.name }));
            setChosen(null);
            await reload();
          }}
        />
      )}
    </div>
  );
}

function CellButton({
  uses,
  cell,
  untied = false,
  label,
  onOpen,
}: {
  uses: FormUses;
  cell: UseCell;
  untied?: boolean;
  label: string;
  onOpen: () => void;
}) {
  const { t } = useLanguage();
  const names = cell.formIds.flatMap(
    (id) => uses.forms.find((f) => f.id === id)?.name ?? [],
  );
  return (
    <Button
      type="button"
      style={ofCellStyle}
      onClick={onOpen}
      aria-label={`${label} — ${names.join('، ') || t('c1fCellEmpty')}`}
      data-cell-forms={String(names.length)}
    >
      {untied ? (
        <span style={ofCellQuietStyle}>{t('c1fUntied')}</span>
      ) : names.length === 0 ? (
        <>
          <span style={ofCellQuietStyle}>{t('c1fCellEmpty')}</span>
          <span>{t('c1fCellAdd')}</span>
        </>
      ) : (
        names.map((name, nth) => (
          <bdi key={name} style={nth === 0 ? undefined : ofCellQuietStyle}>
            {names.length === 1 ? name : `${nth + 1}. ${name}`}
          </bdi>
        ))
      )}
    </Button>
  );
}

function LinesTable({
  uses,
  search,
  onSearch,
  onOpen,
}: {
  uses: FormUses;
  search: string;
  onSearch: (next: string) => void;
  onOpen: (place: ChosenPlace) => void;
}) {
  const { t } = useLanguage();
  const wanted = normalizeForSearch(search);
  const lines = uses.lines.filter((line) =>
    normalizeForSearch(line.nameAr).includes(wanted),
  );
  const row = (line: UseLine) => {
    const cellOf = (kind: (typeof KINDS)[number]) =>
      line.kinds.find((k) => k.kind === kind)!;
    const placeOf = (kind: (typeof KINDS)[number]) => ({
      applicationKind: kind,
      insuranceLineId: line.insuranceLineId ?? undefined,
      officeInsuranceLineId: line.officeInsuranceLineId ?? undefined,
    });
    return (
      <Tr key={lineKey(line)} data-line={line.nameAr}>
        <Td>
          <span style={ofLineNameStyle}>
            <bdi>{line.nameAr}</bdi>
            {line.officeInsuranceLineId ? (
              <Badge>{t('c1fOwnLine')}</Badge>
            ) : null}
          </span>
        </Td>
        {KINDS.map((kind) => {
          const cell = cellOf(kind);
          const word = t(APPLICATION_KIND_WORD[kind]);
          return (
            <Td key={kind} data-cell-label={word} data-kind={kind}>
              <CellButton
                uses={uses}
                cell={cell}
                untied={cell.untied}
                label={t('c1fCellOpen', { النوع: line.nameAr, الطلب: word })}
                onOpen={() =>
                  onOpen({
                    name: `${line.nameAr} — ${word}`,
                    cell,
                    place: placeOf(kind),
                    others: KINDS.filter((k) => k !== kind).map((k) => ({
                      word: t(APPLICATION_KIND_WORD[k]),
                      place: placeOf(k),
                    })),
                  })
                }
              />
            </Td>
          );
        })}
      </Tr>
    );
  };
  const group = (category: UseLine['category'], title: string) => {
    const of = lines.filter((line) => line.category === category);
    return of.length === 0 ? null : (
      <section style={cfStackStyle} data-line-group={category}>
        <h2 style={cfHeadingStyle}>{title}</h2>
        <Table data-pipeline-table="">
          <thead>
            <tr>
              <Th>{t('c1fLineColumn')}</Th>
              {KINDS.map((kind) => (
                <Th key={kind}>{t(APPLICATION_KIND_WORD[kind])}</Th>
              ))}
            </tr>
          </thead>
          <tbody>{of.map(row)}</tbody>
        </Table>
      </section>
    );
  };
  return (
    <>
      <Field label={t('c1fLineSearch')} style={ofSearchStyle}>
        {(props) => (
          <TextInput
            {...props}
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            data-testid="office-form-line-search"
          />
        )}
      </Field>
      {lines.length === 0 ? (
        <EmptyState
          title={t('c1fLineNone')}
          description={t('c1fLineNoneNext')}
        />
      ) : (
        <>
          {group('GENERAL', t('c1fGroupGeneral'))}
          {group('LIFE', t('c1fGroupLife'))}
        </>
      )}
    </>
  );
}
