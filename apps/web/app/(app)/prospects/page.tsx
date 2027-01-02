'use client';

import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import {
  useNewestAnswer,
  useSearchAsTyped,
} from '../../../lib/navigation/search-as-typed';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { listProspects, type Prospect } from '../../../lib/prospect/prospect-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Button,
  Field,
  FilterBar,
  Form,
  TextInput,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

export default function ProspectsPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [prospects, setProspects] = useState<Prospect[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Part F item #6 — bilingual full-text search over companyName +
  // contactPerson. Submit-triggered, matching customers/page.tsx's own.
  const [search, setSearch] = useKeptOnReturn('/prospects', 'search', '');
  const [searchTerm, setSearchTerm] = useKeptOnReturn('/prospects', 'searchTerm', '');
  useSearchAsTyped(search, searchTerm, setSearchTerm);
  const ask = useNewestAnswer();

  const loadProspects = useCallback(async (term: string) => {
    const mine = ask();
    try {
      const result = await listProspects(term ? { search: term } : {});
      if (!mine()) return;
      setProspects(result);
      setLoadError(null);
    } catch (err) {
      if (!mine()) return;
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'prosRefusalAct', 'prospect.read')
          : actionErrorText(err, t, 'prosLoadError'),
      );
    }
  }, [t, ask]);

  function onSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setSearchTerm(search);
  }

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await loadProspects(searchTerm);
    })();
  }, [user, searchTerm, loadProspects, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, and this is the FIRST STAGE-LESS list to wear it.
        *
        * ## 🔴 WHY IT COULD NOT BEFORE, AND WHAT CHANGED IN THE PRIMITIVE
        *
        * `ListPage` is `PageHeader` + `Pipeline`, and `Pipeline` REQUIRED a stage word and a
        * days-in-stage figure on every row. Measured, `GET /prospects` returns a plain array with
        * no stage-entry timestamp anywhere — so this screen could only have filled a «days in
        * stage» column by inventing the number, which is the restructure asserting a fact the data
        * does not carry. ⟶ Both columns switch off by their LABEL being absent, exactly the way
        * `labels.stale` already did, and `Pipeline`'s own header argues for that shape.
        *
        * ## ⟶ WHAT THE READER GAINS, WHICH IS THE POINT RATHER THAN THE TEMPLATE
        *
        * A card grid becomes a table with a search row on ONE grid line, the row's name opening
        * the record, and an empty state that distinguishes «nothing matches what you searched»
        * from «there are none yet» — this screen had both sentences already and showed them in a
        * bare `<p>`.
        *
        * ⛔ AND NO CREATE BUTTON, which is a measurement rather than an omission: a prospect is
        * made by QUALIFYING a lead (`/prospects/new?leadId=…`), so there is no «+ new prospect»
        * act on this screen to name. `createAction={null}` says that, where a disabled button
        * would say «you may not» to a reader who simply starts elsewhere.
        */}
      <ListPage
        title={t('prosHeading')}
        description={t('prosIntro')}
        createAction={null}
        list={{
          testId: 'prospects',
          /* ⛔ NO STAGES. A prospect's `status` is a state, not a position in a pipeline this
             screen walks — and an empty strip over one would be a band with nothing in it. */
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          /*
           * 🔴 `commonStatus` AND NOT `commonStatusLabel`, WHICH IS A DEFECT OF MINE FROM EARLIER
           * IN THIS SAME MESSAGE. `commonStatusLabel`'s value is «الحالة:» — WITH A COLON — because
           * it labels an INLINE meta row, and measured, every one of its other six readers renders
           * it as `{t('commonStatusLabel')}{' '}` followed by the value. As a `<Th>` it drew a
           * column heading with a trailing colon.
           *
           * ⛔ And no key was written: `commonStatus` is «الحالة» / «Status», colon-free, and has
           * shipped all along — decision 180 ruling 1's own instruction, applied to a heading.
           */
          columns: [t('prosdColSector'), t('prosdColLocation'), t('commonStatus')],
          rows:
            prospects === null
              ? null
              : prospects.map((prospect) => ({
                  id: prospect.id,
                  name: prospect.companyName,
                  href: `/prospects/${prospect.id}`,
                  cells: [
                    prospect.sector ?? '',
                    prospect.location ? <bdi>{prospect.location}</bdi> : '',
                    t(ENUM_LABEL.ProspectStatus[prospect.status]),
                  ],
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED. `GET /prospects` does not page — it returns the array — so the
             figures say «showing 1-N of N» truthfully rather than implying a second page. */
          page: 0,
          pageSize: prospects?.length ?? 0,
          total: prospects?.length ?? 0,
          onPageChange: () => undefined,
          filters: (
            <Form labels={{ search: t('commonSearch') }} onValidSubmit={onSearchSubmit}>
              <FilterBar
                actions={
                  <Button type="submit" variant="primary">
                    {t('commonSearch')}
                  </Button>
                }
              >
                <Field label={t('commonSearch')} name="search">
                  {(fieldProps) => (
                    <TextInput
                      {...fieldProps}
                      name="search"
                      dir="auto"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t('prosSearchPlaceholder')}
                    />
                  )}
                </Field>
              </FilterBar>
            </Form>
          ),
          labels: {
            name: t('prosnCompanyName'),
            /* ⛔ NO `stage` AND NO `daysInStage` — see the note above. Omitting them is what turns
               the two columns off, rather than a per-row empty string that would draw a blank
               cell under a heading promising a figure. */
            action: t('leadsColAction'),
            /* ⛔ NO `orderLegend` EITHER. Every shipped one says «longest in stage first», which
               is a sentence about a stage this list does not have — and `GET /prospects` declares
               no order of its own, so any legend here would be a claim nobody has checked. */
            /* ⚠️ THE TWO SENTENCES THIS SCREEN ALREADY HAD, and the distinction is the whole
               value: «nothing matches» is a search result and «none yet» is a state of the book. */
            empty: searchTerm ? t('prosNoneMatch') : t('prosNone'),
            stripLabel: t('prosHeading'),
            terminalStripLabel: t('prosHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />
    </main>
  );
}
