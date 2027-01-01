'use client';

import { useState, type ReactNode } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import { formatDate, formatDateTimeToMinute } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  downloadOfficerPaper,
  getPrivacyOfficer,
  type OfficerConditionRow,
  type PrivacyOfficer,
  type PrivacyOfficerView,
} from '../../lib/staff/office-staff-api';
import { Badge, Button, EmptyState, Note, SkeletonList } from '../ui';
import { LtrOr } from '../ui/Ltr';
import {
  cfCardStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { brPanelStackStyle } from '../broker-relations/broker-relations.styles';
import { rrSectionStyle } from '../regulatory-returns/regulatory-returns.styles';
import {
  LoadFailed,
  OpenPaperButton,
  ShowAllButton,
  useShownRows,
  useTabData,
  type TabRefusal,
} from '../regulatory-returns/shared';
import { OfficerPanel, type OfficerPanelKind } from './OfficerPanel';
import { usePersonName } from './form-pieces';
import { CONDITION_LABEL, OFFICER_GAP_LABEL } from './office-staff-words';
import {
  osFactStyle,
  osFactTermStyle,
  osFactValueStyle,
  osFactsStyle,
  osGapListStyle,
} from './office-staff.styles';

/*
 * MODULE 16 items 12 and 13 — the data-protection officer, from inside the office or outside it:
 * his contacts, contract, the notice to the Unit, and the five conditions with what proves each.
 *
 * ⛔ A RECORD, NEVER AN ACCOUNT. What is missing is declared at the top and blocks nothing.
 * ⛔ Combining this job with the office manager's has its own declaration, elsewhere, untouched.
 */

const refusal: TabRefusal = (t) =>
  permissionRefusal(t, 'm16oRefusalOfficer', 'dpo-officer.read');

export function OfficerTab({ canManage }: { canManage: boolean }) {
  const { t, language } = useLanguage();
  const personName = usePersonName();
  const { data, setData, error, reload } = useTabData<PrivacyOfficerView>(
    getPrivacyOfficer,
    refusal,
  );
  const [panel, setPanel] = useState<OfficerPanelKind | null>(null);
  const [saved, setSaved] = useState(false);
  const earlier = useShownRows(data?.earlier ?? [], 5);

  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="os-officer-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={4} label={t('commonLoading')} />;
  }

  const date = (iso: string) => formatDate(iso, language);
  const start = (next: OfficerPanelKind) => {
    setSaved(false);
    setPanel(next);
  };

  const fact = (term: TranslationKey, value: ReactNode) => (
    <div style={osFactStyle}>
      <dt style={osFactTermStyle}>{t(term)}</dt>
      <dd style={osFactValueStyle}>{value}</dd>
    </div>
  );
  const missing = <span style={cfQuietStyle}>{t('m16oNotRecorded')}</span>;

  const paper = (
    o: PrivacyOfficer,
    documentId: string | null,
    label: TranslationKey,
  ) =>
    documentId === null ? null : (
      <OpenPaperButton
        label={t(label)}
        fileName={null}
        fallbackName={t(label)}
        fetchPaper={() => downloadOfficerPaper(o.id, documentId)}
        testId={`os-officer-paper-${documentId}`}
      />
    );

  function facts(o: PrivacyOfficer) {
    return (
      <dl style={osFactsStyle}>
        {fact(
          'm16oPlacement',
          t(o.placement === 'INSIDE' ? 'm16oInside' : 'm16oOutside'),
        )}
        {/* OWNER DECISION 242/5 — whose account signs the officer's row of an impact assessment. */}
        {o.placement === 'INSIDE'
          ? fact(
              'm18bOfficerAccountFact',
              o.account ? (
                <bdi data-os-officer-account="">
                  {o.account.name ?? t('commonNameNotResolved')}
                </bdi>
              ) : (
                missing
              ),
            )
          : null}
        {fact(
          'm16oOfficerPhone',
          <LtrOr value={o.phone} fallback={t('m16oNotRecorded')} />,
        )}
        {fact(
          'm16oOfficerEmail',
          <LtrOr value={o.email} fallback={t('m16oNotRecorded')} />,
        )}
        {fact(
          'm16oOfficerAddress',
          o.address ? <bdi>{o.address}</bdi> : missing,
        )}
        {fact('m16oStartedOn', date(o.startedOn))}
        {o.placement === 'OUTSIDE'
          ? fact(
              'm16oContract',
              o.contract.signedOn === null ? (
                missing
              ) : (
                <>
                  {t('m16oContractLine', {
                    البداية: date(o.contract.signedOn),
                  })}
                  {o.contract.endsOn === null
                    ? null
                    : `${language === 'AR' ? '، ' : ', '}${t(
                        'm16oContractUntil',
                        {
                          النهاية: date(o.contract.endsOn),
                        },
                      )}`}{' '}
                  {o.contract.expiry === 'ENDED' ? (
                    <Badge tone="danger">{t('m16oExpiryEnded')}</Badge>
                  ) : o.contract.expiry === 'ENDING' ? (
                    <Badge tone="warning">{t('m16oExpiryEnding')}</Badge>
                  ) : null}
                </>
              ),
            )
          : null}
        {fact(
          'm16oUnitNotice',
          o.unitNotice.on === null
            ? missing
            : t('m16oNoticeOn', { التاريخ: date(o.unitNotice.on) }),
        )}
      </dl>
    );
  }

  function condition(
    o: PrivacyOfficer,
    row: OfficerConditionRow,
    edit: boolean,
  ) {
    return (
      <li
        key={row.condition}
        style={cfListRowStyle}
        data-condition={row.condition}
      >
        <div style={cfTightStackStyle}>
          <div style={cfRowStyle}>
            <span>{t(CONDITION_LABEL[row.condition])}</span>
            {row.met === null ? (
              <Badge tone="neutral">{t('m16oCondUnknown')}</Badge>
            ) : row.met ? (
              <Badge tone="success">{t('m16oCondMet')}</Badge>
            ) : (
              <Badge tone="danger">{t('m16oCondNotMet')}</Badge>
            )}
          </div>
          {row.evidence === null ? null : (
            <p style={cfLineStyle}>
              <bdi>{row.evidence}</bdi>
            </p>
          )}
          {row.recordedAt === null ? null : (
            <p style={cfQuietStyle}>
              {t('m16oRecordedBy', {
                الاسم: personName(row.recordedByName),
                الوقت: formatDateTimeToMinute(row.recordedAt, language),
              })}
            </p>
          )}
        </div>
        <div style={cfRowStyle}>
          {paper(o, row.documentId, 'm16oOpenEvidence')}
          {edit ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                start({
                  kind: 'condition',
                  officer: o,
                  condition: row.condition,
                })
              }
              data-testid={`os-condition-act-${row.condition}`}
            >
              {t(row.met === null ? 'm16oCondRecord' : 'm16oCondCorrect')}
            </Button>
          ) : null}
        </div>
      </li>
    );
  }

  const o = data.serving;
  const gaps = data.gaps ?? [];
  const recordedLine = (officer: PrivacyOfficer) => (
    <p style={cfQuietStyle}>
      {t('m16oRecordedBy', {
        الاسم: personName(officer.recordedByName),
        الوقت: formatDateTimeToMinute(officer.recordedAt, language),
      })}
    </p>
  );

  return (
    <div style={brPanelStackStyle} data-testid="os-officer">
      {saved ? (
        <Note tone="info" role="status" data-testid="os-officer-saved">
          {t('m16oSaved')}
        </Note>
      ) : null}

      {o === null ? (
        <EmptyState
          title={t('m16oOfficerNone')}
          description={t(
            canManage ? 'm16oOfficerNoneNext' : 'm16oOfficerNoneReader',
          )}
          action={
            canManage ? (
              <Button
                variant="primary"
                onClick={() => start({ kind: 'new' })}
                data-testid="os-officer-new"
              >
                {t('m16oOfficerNew')}
              </Button>
            ) : undefined
          }
          data-testid="os-officer-empty"
        />
      ) : (
        <>
          {gaps.length > 0 ? (
            <Note tone="warning" data-testid="os-officer-gaps">
              <strong>{t('m16oGapsHeading')}</strong>
              <ul style={osGapListStyle}>
                {gaps.map((gap) => (
                  <li key={gap} data-gap={gap}>
                    {t(OFFICER_GAP_LABEL[gap])}
                  </li>
                ))}
              </ul>
            </Note>
          ) : (
            <Note tone="info" data-testid="os-officer-complete">
              {t('m16oOfficerComplete')}
            </Note>
          )}
          <section style={cfCardStyle} data-officer={o.id}>
            <h2 style={cfHeadingStyle}>
              <bdi>{o.fullName}</bdi>
            </h2>
            {facts(o)}
            <div style={cfRowStyle}>
              {paper(o, o.contract.documentId, 'm16oOpenContract')}
              {paper(o, o.unitNotice.documentId, 'm16oOpenUnitNotice')}
            </div>
            {recordedLine(o)}
            {canManage ? (
              <div style={cfRowStyle}>
                <Button
                  variant="primary"
                  onClick={() => start({ kind: 'edit', officer: o })}
                  data-testid="os-officer-edit"
                >
                  {t('m16oOfficerEdit')}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => start({ kind: 'end', officer: o })}
                  data-testid="os-officer-end"
                >
                  {t('m16oOfficerEnd')}
                </Button>
              </div>
            ) : null}
          </section>
          <section style={cfCardStyle}>
            <h2 style={cfHeadingStyle}>{t('m16oConditionsHeading')}</h2>
            <ul style={cfListStyle} data-testid="os-conditions">
              {(o.conditions ?? []).map((row) => condition(o, row, canManage))}
            </ul>
          </section>
        </>
      )}

      {(data.earlier ?? []).length === 0 ? null : (
        <section style={rrSectionStyle}>
          <h2 style={cfHeadingStyle}>
            {t('m16oEarlierHeading', { العدد: data.earlier.length })}
          </h2>
          <ul style={cfListStyle} data-testid="os-officer-earlier">
            {earlier.shown.map((officer) => (
              <li
                key={officer.id}
                style={cfCardStyle}
                data-officer={officer.id}
              >
                <div style={cfRowStyle}>
                  <h3 style={cfHeadingStyle}>
                    <bdi>{officer.fullName}</bdi>
                  </h3>
                  <span style={cfQuietStyle}>
                    {t('m16oServedFromTo', {
                      البداية: date(officer.startedOn),
                      النهاية: officer.endedOn ? date(officer.endedOn) : '—',
                    })}
                  </span>
                </div>
                <div style={cfRowStyle}>
                  {paper(
                    officer,
                    officer.contract.documentId,
                    'm16oOpenContract',
                  )}
                  {paper(
                    officer,
                    officer.unitNotice.documentId,
                    'm16oOpenUnitNotice',
                  )}
                </div>
                <details>
                  <summary>{t('m16oConditionsHeading')}</summary>
                  <ul style={cfListStyle}>
                    {(officer.conditions ?? []).map((row) =>
                      condition(officer, row, false),
                    )}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
          <ShowAllButton
            total={data.earlier.length}
            all={earlier.all}
            hidden={earlier.hidden}
            onToggle={() => earlier.setAll(!earlier.all)}
            testId="os-officer-earlier-all"
          />
        </section>
      )}

      {panel === null ? null : (
        <OfficerPanel
          key={panel.kind === 'condition' ? panel.condition : panel.kind}
          panel={panel}
          onClose={() => setPanel(null)}
          onSaved={(next) => {
            setData(next);
            setPanel(null);
            setSaved(true);
          }}
        />
      )}
    </div>
  );
}
