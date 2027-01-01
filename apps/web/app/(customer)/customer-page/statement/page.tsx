'use client';

/**
 * MODULE 17 items 3, 5 and 6 — THE STATEMENT OF ACCOUNT, OPENED BY THE CUSTOMER FROM HIS MESSAGE.
 *
 * It opens again for a few days from the first time (owner decision 251), and the page says until when.
 * Both papers came with it: no second call is made and nothing is asked of the office again. ⛔ No account, no sign-in, no link to any other page.
 */
import { useState, useSyncExternalStore } from 'react';

import { StatementSheetView } from '../../../../components/customer-statement/StatementSheetView';
import {
  CustomerLinkGate,
  CustomerPageShell,
} from '../../../../components/customer-page/CustomerLinkGate';
import { Button } from '../../../../components/ui';
import { cfLineStyle } from '../../../../components/claim/claim-follow.styles';
import { customerPageAnswersStyle } from '../../../../components/mandate/mandate.styles';
import { formatDateTime } from '../../../../lib/i18n/format';
import { ReadIn, useLanguage } from '../../../../lib/i18n/language-context';
import {
  openStatementPage,
  viewStatementPage,
  type CustomerPageStatement,
} from '../../../../lib/mandate/customer-page-api';
import { saveBase64Pdf } from '../../../../lib/customer-statement/save-file';

const never = () => () => undefined;
/** The language of the message he came from; what it says about him is nothing. */
const asked = () =>
  new URLSearchParams(window.location.search).get('language') === 'en'
    ? 'EN'
    : 'AR';

export default function StatementPage() {
  const language = useSyncExternalStore(never, asked, () => 'AR' as const);
  return (
    <ReadIn language={language}>
      <Gate />
    </ReadIn>
  );
}

function Gate() {
  const { t } = useLanguage();
  return (
    <CustomerLinkGate<CustomerPageStatement>
      open={openStatementPage}
      view={viewStatementPage}
      title={(officeName) => t('m17CpTitle', { المكتب: officeName })}
      beforeOpening={t('m17CpOnce')}
    >
      {(statement) => <Opened statement={statement} />}
    </CustomerLinkGate>
  );
}

function Opened({ statement }: { statement: CustomerPageStatement }) {
  const { t, language } = useLanguage();
  const { sheet, files } = statement;
  const [large, setLarge] = useState(sheet.largeType);
  return (
    <CustomerPageShell wide>
      <p style={cfLineStyle} role="status">
        {t('m17CpKeepIt', {
          الوقت: formatDateTime(statement.readableUntil, language),
        })}
      </p>
      <div style={customerPageAnswersStyle}>
        <Button
          variant="primary"
          onClick={() => saveBase64Pdf(files.regular, t('m17CpFileName'))}
          data-testid="statement-save"
        >
          {t('m17CpDownload')}
        </Button>
        <Button
          variant="secondary"
          onClick={() => saveBase64Pdf(files.large, t('m17CpFileNameLarge'))}
          data-testid="statement-save-large"
        >
          {t('m17CpDownloadLarge')}
        </Button>
        <Button
          variant="secondary"
          aria-pressed={large}
          onClick={() => setLarge(!large)}
          data-testid="statement-large"
        >
          {t('m17CpLargeType')}
        </Button>
      </div>
      <StatementSheetView sheet={sheet} topHeading={1} largeType={large} />
    </CustomerPageShell>
  );
}
