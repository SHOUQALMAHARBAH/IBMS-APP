'use client';

/**
 * MODULE 19 PART 1, WHAT WAS LEFT, ITEM 1 — LINKING AN OFFICE'S RECORD TO A REGISTERED COMPANY.
 *
 * 🔴 WHY THIS EXISTS. A request goes through the portal only when the office's record of the
 * company is linked to the company's own organization, and until now NO SCREEN made that link:
 * `POST` and `DELETE /insurers/:id/company-link` had no caller in this app, and only the demo
 * seed linked anything. So a real office could not use the portal at all. Register entry 120
 * deferred this screen to the portal's module by name.
 *
 * WHAT IT DOES, in the order the reader meets it:
 *
 *   - it says whether the record is linked, and to WHICH company — the Arabic name and the
 *     registration number, because two companies can carry near-identical names;
 *   - linking: the company is CHOSEN from the registered ones by its Arabic name, its number is
 *     shown to confirm, and the panel says what changes BEFORE the button is pressed — the
 *     company's own details are then answered by the company;
 *   - unlinking states its reason in writing, and the reason is recorded with the act.
 *
 * ⛔ A CONTROL A READER CANNOT USE IS NOT ON THEIR SCREEN (frontend directive). The link button
 * needs `insurer.company.link`, the unlink button `insurer.company.unlink`, and the list of
 * registered companies is not even REQUESTED for a reader who cannot link. The state itself —
 * linked or not, and to whom — is a fact of the file and every reader of the file sees it.
 *
 * ⚠️ THE ERROR IS DRAWN INSIDE THE PANEL: one drawn at page level is behind the panel's scrim.
 */
import { LtrOr } from '../ui/Ltr';
import { ltrIsolateOrNull } from '../../lib/i18n/bidi';
import { useEffect, useState } from 'react';
import { actionErrorText } from '../../lib/i18n/action-error';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  linkInsurerCompany,
  listRegisteredCompanies,
  unlinkInsurerCompany,
  type Insurer,
  type RegisteredCompany,
} from '../../lib/insurer/insurer-api';
import {
  Badge,
  Button,
  ErrorState,
  Field,
  Form,
  Note,
  PickList,
  TextInput,
} from '../ui';
import { SidePanel } from '../ui/SidePanel';
import {
  agreementFormStyle,
  agreementHeadRowStyle,
  agreementHeadingStyle,
  companyLinkSectionStyle,
  detailGridStyle,
  fieldLabelStyle,
  fieldValueStyle,
} from './insurer.styles';

/** The fewest characters an unlink reason may hold — the api's own floor. */
const UNLINK_REASON_MIN_LENGTH = 10;

interface Props {
  insurer: Insurer;
  canLink: boolean;
  canUnlink: boolean;
  /** The file as the api answered after the act — the caller replaces what it shows. */
  onChanged: (next: Insurer) => void;
}

export function InsurerCompanyLink({
  insurer,
  canLink,
  canUnlink,
  onChanged,
}: Props) {
  const { t, language } = useLanguage();
  const linked = insurer.linkedCompany ?? null;
  const isLinked = (insurer.insuranceCompanyId ?? null) !== null;

  const [panel, setPanel] = useState<'link' | 'unlink' | null>(null);
  const [companies, setCompanies] = useState<
    (RegisteredCompany & { id: string })[] | null
  >(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Asked only when the link panel is open, so only on behalf of a reader who may link.
  useEffect(() => {
    if (panel !== 'link') return;
    let live = true;
    listRegisteredCompanies()
      .then((rows) => {
        if (live) setCompanies(rows ?? []);
      })
      .catch((err: unknown) => {
        if (live) {
          setCompanies([]);
          setError(actionErrorText(err, t, 'insLinkError'));
        }
      });
    return () => {
      live = false;
    };
  }, [panel, t]);

  const companyName = (company: RegisteredCompany) =>
    language === 'AR' ? company.nameAr : company.name;
  const chosen = (companies ?? []).find((c) => c.id === chosenId) ?? null;

  function close() {
    setPanel(null);
    setChosenId(null);
    setReason('');
    setError(null);
  }

  function numbers(company: RegisteredCompany) {
    return (
      <div style={detailGridStyle}>
        <div>
          <div style={fieldLabelStyle}>
            {t('companyCommercialRegistrationNo')}
          </div>
          <div style={fieldValueStyle} data-company-registration-no="">
            <LtrOr
              value={company.commercialRegistrationNo}
              fallback={t('insLinkNumberNotRecorded')}
            />
          </div>
        </div>
        <div>
          <div style={fieldLabelStyle}>
            {t('companyNationalEstablishmentNo')}
          </div>
          <div style={fieldValueStyle} data-company-establishment-no="">
            <LtrOr
              value={company.nationalEstablishmentNo}
              fallback={t('insLinkNumberNotRecorded')}
            />
          </div>
        </div>
      </div>
    );
  }

  function submitLink() {
    if (chosenId === null) {
      setError(t('insLinkChooseFirst'));
      return;
    }
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        onChanged(await linkInsurerCompany(insurer.id, chosenId));
        close();
      } catch (err) {
        setError(actionErrorText(err, t, 'insLinkError'));
      } finally {
        setBusy(false);
      }
    })();
  }

  function submitUnlink() {
    const written = reason.trim();
    if (written.length < UNLINK_REASON_MIN_LENGTH) {
      setError(t('insUnlinkReasonTooShort'));
      return;
    }
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        onChanged(await unlinkInsurerCompany(insurer.id, written));
        close();
      } catch (err) {
        setError(actionErrorText(err, t, 'insUnlinkError'));
      } finally {
        setBusy(false);
      }
    })();
  }

  return (
    <section
      style={companyLinkSectionStyle}
      data-insurer-company-link={isLinked ? 'linked' : 'not-linked'}
    >
      <div style={agreementHeadRowStyle}>
        <h3 style={agreementHeadingStyle}>{t('insLinkHeading')}</h3>
        {isLinked && canUnlink ? (
          <Button
            type="button"
            variant="secondary"
            data-insurer-unlink-open=""
            onClick={() => setPanel('unlink')}
          >
            {t('insUnlinkButton')}
          </Button>
        ) : null}
        {!isLinked && canLink ? (
          <Button
            type="button"
            variant="secondary"
            data-insurer-link-open=""
            onClick={() => setPanel('link')}
          >
            {t('insLinkButton')}
          </Button>
        ) : null}
      </div>

      {isLinked ? (
        <>
          <div>
            <Badge tone="info">{t('insLinkLinkedTo')}</Badge>{' '}
            <bdi data-insurer-linked-company="">
              {linked !== null ? companyName(linked) : ''}
            </bdi>
          </div>
          {linked !== null ? numbers(linked) : null}
          {linked !== null ? (
            // What the company wrote on its own card, module 19: its offices write to these two.
            <div style={detailGridStyle} data-company-card="">
              {(
                [
                  ['companyQuotationEmail', linked.quotationEmail],
                  ['companyClaimsEmail', linked.claimsEmail],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <div style={fieldLabelStyle}>{t(label)}</div>
                  <div style={fieldValueStyle}>
                    <LtrOr
                      value={value ?? null}
                      fallback={t('insLinkNumberNotRecorded')}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <Note role="status">{t('insLinkNotLinked')}</Note>
      )}

      {panel === 'link' ? (
        <SidePanel
          open
          heading={t('insLinkHeading')}
          closeLabel={t('commonClose')}
          testId="insurer-company-link-panel"
          onClose={close}
        >
          <Form
            labels={{}}
            onValidSubmit={(event) => {
              event.preventDefault();
              submitLink();
            }}
            style={agreementFormStyle}
          >
            {/* What changes is said BEFORE the choice, not after the button. */}
            <Note tone="warning" data-insurer-link-what-changes="">
              {t('insLinkWhatChanges')}
            </Note>
            {companies !== null && companies.length === 0 ? (
              <Note role="status">{t('insLinkNoCompanies')}</Note>
            ) : (
              <PickList
                label={t('insLinkPickLabel')}
                searchLabel={t('commonSearch')}
                noMatchesLabel={t('commonNoMatches')}
                testId="insurer-company-link-pick"
                options={(companies ?? []).map((company) => ({
                  value: company.id,
                  label: companyName(company),
                  detail:
                    ltrIsolateOrNull(
                      company.commercialRegistrationNo ??
                        company.nationalEstablishmentNo,
                    ) ?? undefined,
                }))}
                selected={chosenId !== null ? [chosenId] : []}
                onChange={(next) => {
                  setChosenId(next[0] ?? null);
                  setError(null);
                }}
              />
            )}
            {chosen !== null ? (
              <div data-insurer-link-chosen="">
                <div style={fieldLabelStyle}>{t('insLinkChosen')}</div>
                <div style={fieldValueStyle}>
                  <bdi>{companyName(chosen)}</bdi>
                </div>
                {numbers(chosen)}
              </div>
            ) : null}
            {error !== null ? (
              <ErrorState title={error} data-insurer-link-error="" />
            ) : null}
            <Button
              type="submit"
              variant="primary"
              disabled={busy}
              data-insurer-link-submit=""
            >
              {busy ? t('commonWorking') : t('insLinkConfirmButton')}
            </Button>
          </Form>
        </SidePanel>
      ) : null}

      {panel === 'unlink' ? (
        <SidePanel
          open
          heading={t('insUnlinkHeading')}
          closeLabel={t('commonClose')}
          testId="insurer-company-unlink-panel"
          onClose={close}
        >
          <Form
            labels={{ reason: t('insUnlinkReasonLabel') }}
            onValidSubmit={(event) => {
              event.preventDefault();
              submitUnlink();
            }}
            style={agreementFormStyle}
          >
            <Note tone="warning" data-insurer-unlink-what-changes="">
              {t('insUnlinkWhatChanges')}
            </Note>
            <Field label={t('insUnlinkReasonLabel')} name="reason" required>
              {(props) => (
                <TextInput
                  {...props}
                  name="reason"
                  required
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setError(null);
                  }}
                />
              )}
            </Field>
            {error !== null ? (
              <ErrorState title={error} data-insurer-unlink-error="" />
            ) : null}
            <Button
              type="submit"
              variant="primary"
              disabled={busy}
              data-insurer-unlink-submit=""
            >
              {busy ? t('commonWorking') : t('insUnlinkConfirmButton')}
            </Button>
          </Form>
        </SidePanel>
      ) : null}
    </section>
  );
}
