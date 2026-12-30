'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { formatDate } from '../../../lib/i18n/format';
import { lineDisplayName } from '../../../lib/i18n/names';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { permissionRefusalAnyOf } from '../../../lib/i18n/permission-refusal';
import {
  ARRIVAL_COMPANY_ANSWERS,
  downloadBrokerMovePaper,
  getBrokerMoves,
  recordArrivalCompanyAnswer,
  recordBrokerArrival,
  recordCustomerDeparture,
  recordHeldPolicy,
  recordSoleBrokerAppointment,
  type ArrivalCompanyAnswer,
  type BrokerArrival,
  type BrokerMovesPage as MovesPage,
  type CustomerDeparture,
  type HeldPolicy,
  type SoleBrokerAppointment,
} from '../../../lib/broker-relations/broker-relations-api';
import {
  Badge,
  Button,
  DateField,
  EmptyState,
  ErrorState,
  Field,
  Form,
  Note,
  Select,
  SidePanel,
  SkeletonList,
  TextArea,
  TextInput,
} from '../../../components/ui';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { Pagination } from '../../../components/ui/Pagination';
import { Ltr } from '../../../components/ui/Ltr';
import { SettingsPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  cfCardStyle,
  cfFormStyle,
  cfGridStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../../../components/claim/claim-follow.styles';
import { brPanelStackStyle } from '../../../components/broker-relations/broker-relations.styles';
import {
  CustomerNameSearch,
  InsurerField,
  LineField,
  LinesField,
  PaperButton,
  PaperField,
  insurerName,
  lineName,
  linesText,
  withoutPlusSign,
} from '../../../components/broker-relations/shared';

/*
 * MODULE 13 items 1, 2, 4, 5 and 7 — a customer arriving from another broker, the policies he
 * still holds through that broker, a customer leaving, and the sole-broker appointment letter.
 *
 * ⛔ THE ARRIVAL FORM OFFERS ONE AUTHORIZATION AND NO CHOICE OF KIND: the customer's own signed
 * one. A letter from this office is never the customer's authorization, so there is no box, no
 * option and no argument for it anywhere on this screen — and the api refuses the kind by name.
 *
 * ⛔ Nothing here reads another office's data (owner decision 224/1): the office records what
 * the customer's own papers say.
 */

type Tab = 'arrivals' | 'held' | 'departures' | 'appointments';
const TABS: readonly Tab[] = ['arrivals', 'held', 'departures', 'appointments'];
type Panel = Tab | 'company' | null;

const TAB_LABEL: Record<Tab, TranslationKey> = {
  arrivals: 'm13TabArrivals',
  held: 'm13TabHeld',
  departures: 'm13TabDepartures',
  appointments: 'm13TabAppointments',
};
const CREATE_LABEL: Record<Tab, TranslationKey> = {
  arrivals: 'm13NewArrival',
  held: 'm13NewHeld',
  departures: 'm13NewDeparture',
  appointments: 'm13NewAppointment',
};
const ANSWER_LABEL: Record<ArrivalCompanyAnswer, TranslationKey> = {
  NOT_YET: 'm13AnswerNotYet',
  ACCEPTED: 'm13AnswerAccepted',
  REFUSED: 'm13AnswerRefused',
};
const ANSWER_TONE: Record<
  ArrivalCompanyAnswer,
  'neutral' | 'success' | 'danger'
> = {
  NOT_YET: 'neutral',
  ACCEPTED: 'success',
  REFUSED: 'danger',
};

/**
 * How many rows one page holds. The SERVER searches and pages (module 13 leftover 4): the
 * browser asks for one page of one tab and never holds a whole list.
 */
const PAGE_SIZE = 25;

export default function BrokerMovesPage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const customerFilter = useSearchParams().get('customerId') ?? '';

  const canRead =
    hasPermission(user, 'broker-move.read') ||
    hasPermission(user, 'broker-move.manage');
  const canManage = hasPermission(user, 'broker-move.manage');

  const [view, setView] = useState<MovesPage | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('arrivals');
  const [page, setPage] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [listBusy, setListBusy] = useState(false);
  // True once the reader pressed a form's save: an empty choice of lines then says so.
  const [linesAsked, setLinesAsked] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // The form's own boxes. One set, cleared whenever a panel opens.
  const [customerId, setCustomerId] = useState('');
  const [insurerId, setInsurerId] = useState('');
  const [lineIds, setLineIds] = useState<string[]>([]);
  const [lineId, setLineId] = useState('');
  const [dateA, setDateA] = useState('');
  const [dateB, setDateB] = useState('');
  const [dateC, setDateC] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [answer, setAnswer] = useState<ArrivalCompanyAnswer>('NOT_YET');
  const [arrival, setArrival] = useState<BrokerArrival | null>(null);

  const load = useCallback(async () => {
    if (!canRead) return;
    setListBusy(true);
    try {
      setView(
        await getBrokerMoves({
          customerId: customerFilter || undefined,
          tab,
          search: searchTerm || undefined,
          page,
          pageSize: PAGE_SIZE,
        }),
      );
      setLoadError(null);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusalAnyOf(t, 'm13MovesRefusalAct', [
              'broker-move.read',
              'broker-move.manage',
            ])
          : actionErrorText(err, t, 'm13LoadError'),
      );
    } finally {
      setListBusy(false);
    }
  }, [canRead, customerFilter, tab, searchTerm, page, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  if (!user) return null;

  if (!canRead) {
    return (
      <main style={pageStackStyle}>
        <ErrorState
          title={permissionRefusalAnyOf(t, 'm13MovesRefusalAct', [
            'broker-move.read',
            'broker-move.manage',
          ])}
        />
      </main>
    );
  }

  function open(next: Exclude<Panel, null>, forArrival?: BrokerArrival) {
    setPanelError(null);
    setMessage(null);
    setLinesAsked(false);
    setCustomerId(customerFilter);
    setInsurerId('');
    setLineIds([]);
    setLineId('');
    setDateA(forArrival?.customerToldCompanyOn ?? '');
    setDateB(forArrival?.companyAnsweredOn ?? '');
    setDateC('');
    setText(forArrival?.companyAnswerNote ?? '');
    setFile(null);
    setAnswer(forArrival?.companyAnswer ?? 'NOT_YET');
    setArrival(forArrival ?? null);
    setPanel(next);
  }

  async function save(act: () => Promise<unknown>, done: TranslationKey) {
    setBusy(true);
    setPanelError(null);
    try {
      await act();
      await load();
      setPanel(null);
      setMessage(t(done));
    } catch (err) {
      setPanelError(actionErrorText(err, t, 'm13ActionError'));
    } finally {
      setBusy(false);
    }
  }

  const choices = view?.choices ?? { lines: [], insurers: [] };
  const date = (iso: string | null) =>
    iso === null ? t('m13NotRecorded') : formatDate(iso, language);

  const customerLink = (customer: { id: string; name: string }) => (
    <Link href={`/customers/${customer.id}`}>
      <bdi>{customer.name}</bdi>
    </Link>
  );

  // A search that finds nobody is not «nothing recorded yet»: it says the word matched nothing.
  const empty = (title: TranslationKey, next: TranslationKey) =>
    searchTerm ? (
      <EmptyState
        title={t('commonNoMatches')}
        data-testid="broker-moves-no-match"
      />
    ) : (
      <EmptyState
        title={t(title)}
        description={canManage ? t(next) : undefined}
        data-testid="broker-moves-empty"
      />
    );

  const arrivalsTab = (rows: BrokerArrival[]) =>
    rows.length === 0 ? (
      empty('m13ArrivalsEmpty', 'm13ArrivalsEmptyNext')
    ) : (
      <ul style={cfListStyle} data-testid="broker-arrivals">
        {rows.map((row) => (
          <li key={row.id} style={cfCardStyle} data-arrival={row.id}>
            <div style={cfRowStyle}>
              <h3 style={cfHeadingStyle}>{customerLink(row.customer)}</h3>
              <Badge tone={ANSWER_TONE[row.companyAnswer]}>
                {t(ANSWER_LABEL[row.companyAnswer])}
              </Badge>
            </div>
            <p style={cfLineStyle}>
              {t('m13ArrivalLine', {
                الشركة: insurerName(row.insurer, language),
                الفروع: linesText(row.lines, language),
              })}
            </p>
            <p style={cfQuietStyle}>
              {t('m13ArrivalSigned', {
                التاريخ: date(row.authorizationSignedOn),
              })}{' '}
              {t('m13ArrivalTold', {
                التاريخ: date(row.customerToldCompanyOn),
              })}
              {row.companyAnsweredOn
                ? ` ${t('m13ArrivalAnswered', { التاريخ: date(row.companyAnsweredOn) })}`
                : ''}
            </p>
            {row.companyAnswerNote ? (
              <p style={cfQuietStyle}>
                <bdi>{row.companyAnswerNote}</bdi>
              </p>
            ) : null}
            <div style={cfRowStyle}>
              {row.authorizationPaper ? (
                <PaperButton
                  paper={row.authorizationPaper}
                  label={t('m13OpenAuthorization')}
                  fetchPaper={downloadBrokerMovePaper}
                  testId={`arrival-paper-${row.id}`}
                />
              ) : null}
              {canManage ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => open('company', row)}
                  data-testid={`arrival-company-${row.id}`}
                >
                  {t('m13RecordCompanyAnswer')}
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    );

  const heldTab = (v: MovesPage, rows: HeldPolicy[]) => (
    <div style={cfStackStyle}>
      <Note tone="info">
        {v.renewalLeadDays === null
          ? t('m18wHeldIntroNoWindow')
          : t('m13HeldIntro', { الأيام: v.renewalLeadDays })}
      </Note>
      {customerFilter ? (
        <section style={cfCardStyle} data-testid="broker-two-sides">
          <h3 style={cfHeadingStyle}>{t('m13TwoSidesHeading')}</h3>
          <div style={cfGridStyle}>
            <div data-side="office">
              <p style={cfQuietStyle}>{t('m13SideOffice')}</p>
              {v.ownPoliciesInForce.length === 0 ? (
                <p style={cfLineStyle}>{t('m13SideOfficeNone')}</p>
              ) : (
                <ul style={cfListStyle}>
                  {v.ownPoliciesInForce.map((p) => (
                    <li key={p.id} style={cfLineStyle}>
                      <Link href={`/policies/${p.id}`}>
                        <bdi>{lineDisplayName(p, language)}</bdi>
                      </Link>
                      {p.policyNumber ? (
                        <>
                          {' · '}
                          <Ltr>{p.policyNumber}</Ltr>
                        </>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div data-side="other-broker">
              <p style={cfQuietStyle}>{t('m13SideOther')}</p>
              {v.heldElsewhere.length === 0 ? (
                <p style={cfLineStyle}>{t('m13SideOtherNone')}</p>
              ) : (
                <ul style={cfListStyle}>
                  {v.heldElsewhere.map((p) => (
                    <li key={p.id} style={cfLineStyle}>
                      {p.line ? lineName(p.line, language) : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      ) : null}
      {rows.length === 0 ? (
        empty('m13HeldEmpty', 'm13HeldEmptyNext')
      ) : (
        <ul style={cfListStyle} data-testid="broker-held-policies">
          {rows.map((row) => (
            <li key={row.id} style={cfCardStyle} data-held-policy={row.id}>
              <div style={cfRowStyle}>
                <h3 style={cfHeadingStyle}>{customerLink(row.customer)}</h3>
                <Badge tone="neutral">{t('m13HeldBadge')}</Badge>
              </div>
              <p style={cfLineStyle}>
                {t('m13ArrivalLine', {
                  الشركة: insurerName(row.insurer, language),
                  الفروع: row.line ? lineName(row.line, language) : '',
                })}
                {row.policyNumber ? (
                  <>
                    {' · '}
                    <Ltr>{row.policyNumber}</Ltr>
                  </>
                ) : null}
              </p>
              <p style={cfQuietStyle}>
                {t('m13HeldEnds', {
                  التاريخ: date(row.endsOn),
                  الأيام: row.daysLeft,
                })}
              </p>
              <p style={cfQuietStyle} data-held-renewal={row.id}>
                {row.renewalOpportunityId ? (
                  <Link href={`/opportunities/${row.renewalOpportunityId}`}>
                    {t('m13HeldRenewalRaised')}
                  </Link>
                ) : (
                  /* An office with no window opens no renewal: a number of days here would be
                     one nobody set. */
                  <span data-held-window={v.renewalLeadDays === null ? 'none' : 'set'}>
                    {v.renewalLeadDays === null
                      ? t('m18wHeldRenewalNoWindow')
                      : t('m13HeldRenewalLater', { الأيام: v.renewalLeadDays })}
                  </span>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const departuresTab = (rows: CustomerDeparture[]) =>
    rows.length === 0 ? (
      empty('m13DeparturesEmpty', 'm13DeparturesEmptyNext')
    ) : (
      <ul style={cfListStyle} data-testid="broker-departures">
        {rows.map((row) => (
          <li key={row.id} style={cfCardStyle} data-departure={row.id}>
            <h3 style={cfHeadingStyle}>{customerLink(row.customer)}</h3>
            <p style={cfLineStyle}>
              {t('m13DepartureLine', {
                التاريخ: date(row.leftOn),
                الفروع: linesText(row.lines, language),
              })}
            </p>
            {row.note ? (
              <p style={cfQuietStyle}>
                <bdi>{row.note}</bdi>
              </p>
            ) : null}
            <p style={cfQuietStyle}>
              {row.servedPolicies.length === 0
                ? t('m13DepartureNoServed')
                : t('m13DepartureServed', {
                    العدد: row.servedPolicies.length,
                  })}
            </p>
            {row.servedPolicies.length > 0 ? (
              <ul style={cfListStyle}>
                {row.servedPolicies.map((p) => (
                  <li key={p.id} style={cfQuietStyle}>
                    <Link href={`/policies/${p.id}`}>
                      <bdi>{lineDisplayName(p, language)}</bdi>
                    </Link>
                    {' — '}
                    {t('m13ServedUntil', { التاريخ: date(p.expiryDate) })}
                  </li>
                ))}
              </ul>
            ) : null}
            <p style={cfQuietStyle} data-relationship={row.relationship.state}>
              {row.relationship.state === 'ENDS'
                ? t('m13RelationshipEnds', {
                    التاريخ: date(row.relationship.on),
                  })
                : row.relationship.state === 'CONTINUES'
                  ? t('m13RelationshipContinues')
                  : t('m13RelationshipUnknown')}
            </p>
            {row.paper ? (
              <div>
                <PaperButton
                  paper={row.paper}
                  label={t('m13OpenPaper')}
                  fetchPaper={downloadBrokerMovePaper}
                  testId={`departure-paper-${row.id}`}
                />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    );

  const appointmentsTab = (rows: SoleBrokerAppointment[]) =>
    rows.length === 0 ? (
      empty('m13AppointmentsEmpty', 'm13AppointmentsEmptyNext')
    ) : (
      <ul style={cfListStyle} data-testid="broker-appointments">
        {rows.map((row) => (
          <li key={row.id} style={cfCardStyle} data-appointment={row.id}>
            <h3 style={cfHeadingStyle}>{customerLink(row.customer)}</h3>
            <p style={cfLineStyle}>{linesText(row.lines, language)}</p>
            <p style={cfQuietStyle}>
              {t('m13AppointmentDates', {
                التوقيع: date(row.signedOn),
                من: date(row.validFrom),
                إلى: row.validTo ? date(row.validTo) : t('m13OpenEnded'),
              })}
            </p>
            {row.letter ? (
              <div>
                <PaperButton
                  paper={row.letter}
                  label={t('m13OpenLetter')}
                  fetchPaper={downloadBrokerMovePaper}
                  testId={`appointment-letter-${row.id}`}
                />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    );

  const customerBox = (
    <EntitySearch
      kind="customer"
      name="customerId"
      value={customerId}
      onChange={setCustomerId}
      label={t('m13Customer')}
      required
    />
  );

  const submit = (label: TranslationKey, testId: string) => (
    <div>
      <Button
        type="submit"
        variant="primary"
        loading={busy}
        // A list of check boxes has no `required` the browser can refuse, so the press itself
        // is what makes an empty choice of lines say so — beside every other box's sentence.
        onClick={() => setLinesAsked(true)}
        data-testid={testId}
      >
        {t(label)}
      </Button>
    </div>
  );

  const arrivalForm = (
    <Form
      labels={{
        customerId: t('m13Customer'),
        insurerId: t('m13Company'),
        lineIds: t('m13Lines'),
        authorizationSignedOn: t('m13AuthorizationSignedOn'),
        customerToldCompanyOn: t('m13CustomerToldCompanyOn'),
        file: t('m13AuthorizationFile'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (file === null || lineIds.length === 0) return;
        void save(
          () =>
            recordBrokerArrival(
              {
                customerId,
                insurerId,
                lineIds,
                authorizationSignedOn: dateA,
                customerToldCompanyOn: dateB || undefined,
              },
              file,
            ),
          'm13Saved',
        );
      }}
    >
      <Note tone="warning" data-testid="arrival-authorization-rule">
        {t('m13AuthorizationRule')}
      </Note>
      {customerBox}
      <InsurerField
        label={t('m13Company')}
        insurers={choices.insurers}
        value={insurerId}
        onChange={setInsurerId}
        testId="arrival-insurer"
      />
      <LinesField
        label={t('m13Lines')}
        hint={t('m13LinesHint')}
        lines={choices.lines}
        value={lineIds}
        onChange={setLineIds}
        showRequired={linesAsked}
        testId="arrival-lines"
      />
      <DateField
        label={t('m13AuthorizationSignedOn')}
        name="authorizationSignedOn"
        value={dateA}
        onChange={setDateA}
        notFuture
        required
        testId="arrival-signed-on"
      />
      <PaperField
        label={t('m13AuthorizationFile')}
        hint={t('m10PaperFile')}
        name="file"
        required
        file={file}
        onChoose={setFile}
        testId="arrival-file"
      />
      <DateField
        label={t('m13CustomerToldCompanyOn')}
        name="customerToldCompanyOn"
        value={dateB}
        onChange={setDateB}
        notFuture
        hint={t('m13CustomerToldCompanyHint')}
        testId="arrival-told-on"
      />
      {submit('m13SaveArrival', 'arrival-save')}
    </Form>
  );

  const companyForm = arrival ? (
    <Form
      labels={{
        customerToldCompanyOn: t('m13CustomerToldCompanyOn'),
        companyAnswer: t('m13CompanyAnswer'),
        companyAnsweredOn: t('m13CompanyAnsweredOn'),
        companyAnswerNote: t('m13CompanyAnswerNote'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        void save(
          () =>
            recordArrivalCompanyAnswer(arrival.id, {
              // Decision 235/11: the box opens with the date on record, so emptying it is
              // the reader clearing that date — sent as null, stored empty.
              customerToldCompanyOn:
                dateA || (arrival.customerToldCompanyOn ? null : undefined),
              companyAnswer: answer,
              companyAnsweredOn: dateB || undefined,
              companyAnswerNote: text.trim() || undefined,
            }),
          'm13Saved',
        )
      }
    >
      <p style={cfLineStyle}>
        <bdi>{arrival.customer.name}</bdi>
        {' — '}
        {insurerName(arrival.insurer, language)}
      </p>
      <DateField
        label={t('m13CustomerToldCompanyOn')}
        name="customerToldCompanyOn"
        value={dateA}
        onChange={setDateA}
        notFuture
        testId="company-told-on"
      />
      <Field label={t('m13CompanyAnswer')} name="companyAnswer" required>
        {(props) => (
          <Select
            {...props}
            name="companyAnswer"
            required
            value={answer}
            onChange={(e) => setAnswer(e.target.value as ArrivalCompanyAnswer)}
            data-testid="company-answer"
          >
            {ARRIVAL_COMPANY_ANSWERS.map((a) => (
              <option key={a} value={a}>
                {t(ANSWER_LABEL[a])}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <DateField
        label={t('m13CompanyAnsweredOn')}
        name="companyAnsweredOn"
        value={dateB}
        onChange={setDateB}
        notFuture
        required={answer !== 'NOT_YET'}
        testId="company-answered-on"
      />
      <Field label={t('m13CompanyAnswerNote')} name="companyAnswerNote">
        {(props) => (
          <TextArea
            {...props}
            name="companyAnswerNote"
            dir="auto"
            rows={3}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="company-answer-note"
          />
        )}
      </Field>
      {submit('commonSave', 'company-answer-save')}
    </Form>
  ) : null;

  const heldForm = (
    <Form
      labels={{
        customerId: t('m13Customer'),
        insurerId: t('m13Company'),
        lineId: t('m13Line'),
        policyNumber: t('m13PolicyNumberElsewhere'),
        endsOn: t('m13HeldEndsOn'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        void save(
          () =>
            recordHeldPolicy({
              customerId,
              insurerId,
              lineId,
              policyNumber: text.trim() || undefined,
              endsOn: dateA,
            }),
          'm13Saved',
        )
      }
    >
      <Note tone="info">{t('m13HeldRule')}</Note>
      {customerBox}
      <InsurerField
        label={t('m13Company')}
        insurers={choices.insurers}
        value={insurerId}
        onChange={setInsurerId}
        testId="held-insurer"
      />
      <LineField
        label={t('m13Line')}
        lines={choices.lines}
        value={lineId}
        onChange={setLineId}
        testId="held-line"
      />
      <Field label={t('m13PolicyNumberElsewhere')} name="policyNumber">
        {(props) => (
          <TextInput
            {...props}
            name="policyNumber"
            dir="ltr"
            maxLength={80}
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="held-policy-number"
          />
        )}
      </Field>
      <DateField
        label={t('m13HeldEndsOn')}
        name="endsOn"
        value={dateA}
        onChange={setDateA}
        required
        testId="held-ends-on"
      />
      {submit('m13SaveHeld', 'held-save')}
    </Form>
  );

  const departureForm = (
    <Form
      labels={{
        customerId: t('m13Customer'),
        lineIds: t('m13LinesLeft'),
        leftOn: t('m13LeftOn'),
        note: t('m13DepartureNote'),
        file: t('m13DeparturePaper'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (lineIds.length === 0) return;
        void save(
          () =>
            recordCustomerDeparture(
              {
                customerId,
                lineIds,
                leftOn: dateA,
                note: text.trim() || undefined,
              },
              file,
            ),
          'm13SavedDeparture',
        );
      }}
    >
      <Note tone="info">{t('m13DepartureRule')}</Note>
      {customerBox}
      <LinesField
        label={t('m13LinesLeft')}
        hint={t('m13LinesHint')}
        lines={choices.lines}
        value={lineIds}
        onChange={setLineIds}
        showRequired={linesAsked}
        testId="departure-lines"
      />
      <DateField
        label={t('m13LeftOn')}
        name="leftOn"
        value={dateA}
        onChange={setDateA}
        notFuture
        required
        testId="departure-left-on"
      />
      <Field label={t('m13DepartureNote')} name="note">
        {(props) => (
          <TextArea
            {...props}
            name="note"
            dir="auto"
            rows={3}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="departure-note"
          />
        )}
      </Field>
      <PaperField
        label={t('m13DeparturePaper')}
        hint={t('m10PaperFile')}
        name="file"
        file={file}
        onChoose={setFile}
        testId="departure-file"
      />
      {submit('m13SaveDeparture', 'departure-save')}
    </Form>
  );

  const appointmentForm = (
    <Form
      labels={{
        customerId: t('m13Customer'),
        lineIds: t('m13Lines'),
        signedOn: t('m13LetterSignedOn'),
        validFrom: t('m13LetterValidFrom'),
        validTo: t('m13LetterValidTo'),
        file: t('m13LetterFile'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (file === null || lineIds.length === 0) return;
        void save(
          () =>
            recordSoleBrokerAppointment(
              {
                customerId,
                lineIds,
                signedOn: dateA,
                validFrom: dateB,
                validTo: dateC || undefined,
              },
              file,
            ),
          'm13Saved',
        );
      }}
    >
      <Note tone="info">{t('m13LetterRule')}</Note>
      {customerBox}
      <LinesField
        label={t('m13Lines')}
        hint={t('m13LinesHint')}
        lines={choices.lines}
        value={lineIds}
        onChange={setLineIds}
        showRequired={linesAsked}
        testId="appointment-lines"
      />
      <DateField
        label={t('m13LetterSignedOn')}
        name="signedOn"
        value={dateA}
        onChange={setDateA}
        notFuture
        required
        testId="appointment-signed-on"
      />
      <DateField
        label={t('m13LetterValidFrom')}
        name="validFrom"
        value={dateB}
        onChange={setDateB}
        required
        testId="appointment-valid-from"
      />
      <DateField
        label={t('m13LetterValidTo')}
        name="validTo"
        value={dateC}
        onChange={setDateC}
        min={dateB || undefined}
        hint={t('m13LetterValidToHint')}
        testId="appointment-valid-to"
      />
      <PaperField
        label={t('m13LetterFile')}
        hint={t('m10PaperFile')}
        name="file"
        required
        file={file}
        onChoose={setFile}
        testId="appointment-file"
      />
      {submit('m13SaveAppointment', 'appointment-save')}
    </Form>
  );

  const panelHeading: Record<Exclude<Panel, null>, TranslationKey> = {
    ...CREATE_LABEL,
    company: 'm13RecordCompanyAnswer',
  };

  // Counted by the server on the same search, for all four tabs — not the length of a page.
  const counts: Record<Tab, number | null> = {
    arrivals: view?.counts.arrivals ?? null,
    held: view?.counts.held ?? null,
    departures: view?.counts.departures ?? null,
    appointments: view?.counts.appointments ?? null,
  };

  // The page on screen belongs to the tab on screen only once its answer has arrived.
  const shownPage = view !== null && view.tab === tab ? view : null;
  const list =
    shownPage === null ? (
      <SkeletonList rows={4} label={t('commonLoading')} />
    ) : shownPage.tab === 'arrivals' ? (
      arrivalsTab(shownPage.items)
    ) : shownPage.tab === 'held' ? (
      heldTab(shownPage, shownPage.items)
    ) : shownPage.tab === 'departures' ? (
      departuresTab(shownPage.items)
    ) : (
      appointmentsTab(shownPage.items)
    );

  return (
    <main style={pageStackStyle}>
      <SettingsPage
        title={t('m13MovesHeading')}
        description={t('m13MovesIntro')}
        createAction={
          canManage && view ? (
            <Button
              variant="primary"
              onClick={() => open(tab)}
              data-testid="broker-moves-new"
            >
              {t(CREATE_LABEL[tab])}
            </Button>
          ) : undefined
        }
        tabs={TABS.map((key) => ({
          key,
          label: t(TAB_LABEL[key]),
          count: counts[key],
        }))}
        activeTab={tab}
        onSelectTab={(key) => {
          setMessage(null);
          setPage(0);
          setTab(key as Tab);
        }}
        tabStripLabel={t('m13MovesHeading')}
        data-testid="broker-moves"
      >
        <div style={brPanelStackStyle} data-testid="broker-moves-body">
          {message ? (
            <Note tone="info" role="status" data-testid="broker-moves-message">
              {message}
            </Note>
          ) : null}
          {customerFilter && view ? (
            <Note tone="neutral" data-testid="broker-moves-one-customer">
              {t('m13OneCustomer')}{' '}
              <Link href="/broker-moves">{t('m13AllCustomers')}</Link>
            </Note>
          ) : null}
          {loadError ? (
            <ErrorState title={loadError} />
          ) : (
            <>
              {customerFilter ? null : (
                <CustomerNameSearch
                  onSearch={(term) => {
                    setPage(0);
                    setSearchTerm(term);
                  }}
                  testId="broker-moves-search"
                />
              )}
              {shownPage !== null ? (
                <Pagination
                  page={shownPage.page}
                  pageSize={shownPage.pageSize}
                  total={shownPage.total}
                  onPageChange={setPage}
                  busy={listBusy}
                  placement="above"
                />
              ) : null}
              {list}
            </>
          )}
        </div>
      </SettingsPage>

      <SidePanel
        open={panel !== null}
        heading={panel ? withoutPlusSign(t(panelHeading[panel])) : ''}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        testId="broker-moves-panel"
        error={panelError}
      >
        {panel === 'arrivals'
          ? arrivalForm
          : panel === 'company'
            ? companyForm
            : panel === 'held'
              ? heldForm
              : panel === 'departures'
                ? departureForm
                : panel === 'appointments'
                  ? appointmentForm
                  : null}
      </SidePanel>
    </main>
  );
}
