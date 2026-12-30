'use client';

import {
  listPaymentMeans,
  switchPaymentMeans,
} from '../../lib/finance/money-api';
import { PAYMENT_MEANS_LABEL } from '../../lib/finance/payment-means';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { useMoneyAct } from '../finance/money-act';
import { MoneyLoadFailed, useMoneyData } from '../finance/money-list';
import { Badge, Button, Note, SkeletonList } from '../ui';

/** MODULE 8 item 3 — the ten means, and the office switches off the ones it does not use. */
export function PaymentMeansTab() {
  const { t } = useLanguage();
  const act = useMoneyAct('m8MsFailed');
  const { data, failed, reload } = useMoneyData(
    listPaymentMeans,
    'm8MeansLoadError',
  );
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={8} label={t('commonLoading')} />;
  }
  const on = data.filter((m) => m.on).length;
  return (
    <div style={cfStackStyle} data-testid="payment-means">
      <p style={cfQuietStyle}>{t('m8MsMeansIntro')}</p>
      {act.error ? (
        <Note tone="warning" role="alert">
          {act.error}
        </Note>
      ) : null}
      <section style={cfCardStyle}>
        <ul style={cfListStyle}>
          {data.map((m) => (
            <li
              key={m.means}
              style={cfListRowStyle}
              data-means={m.means}
              data-on={m.on}
            >
              <span>
                {t(PAYMENT_MEANS_LABEL[m.means])}{' '}
                {m.on ? null : (
                  <Badge tone="neutral">{t('m8MsSwitchedOff')}</Badge>
                )}
              </span>
              {m.on && on === 1 ? (
                <span style={cfQuietStyle}>{t('m8MsLastOne')}</span>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={act.busy}
                  aria-label={t(m.on ? 'm8MsTurnOffNamed' : 'm8MsTurnOnNamed', {
                    الوسيلة: t(PAYMENT_MEANS_LABEL[m.means]),
                  })}
                  onClick={() =>
                    void act.run(async () => {
                      await switchPaymentMeans(m.means, !m.on);
                      act.say(
                        t(m.on ? 'm8MsTurnedOff' : 'm8MsTurnedOn', {
                          الوسيلة: t(PAYMENT_MEANS_LABEL[m.means]),
                        }),
                      );
                      await reload();
                    })
                  }
                >
                  {t(m.on ? 'm8MsTurnOff' : 'm8MsTurnOn')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>
      {act.toast}
    </div>
  );
}
