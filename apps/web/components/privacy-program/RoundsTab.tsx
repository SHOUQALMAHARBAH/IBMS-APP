'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { formatNumber, formatWholeDay } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  getPrivacyRounds,
  type Round,
  type RoundPlace,
} from '../../lib/privacy-program/privacy-rounds-api';
import {
  cfCardStyle,
  cfGridStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { rrFiguresStyle } from '../regulatory-returns/regulatory-returns.styles';
import {
  FigureBox,
  LoadFailed,
  useTabData,
} from '../regulatory-returns/shared';
import { osNoteLinkStyle } from '../staff/office-staff.styles';
import { Badge, Button, Note, SkeletonList } from '../ui';
import { RoundHistoryPanel } from './RoundHistoryPanel';
import { RoundPanel } from './RoundPanel';
import {
  RESULT_TONE,
  RESULT_WORD,
  ROUND_WORDS,
  STATE_TONE,
  STATE_WORD,
} from './rounds-words';
import { roundsRefusal } from './rounds-refusal';

const cardsStyle = { ...cfListStyle, ...cfGridStyle };

/** The eight rounds, the late ones first: what each is, when it was last done, and its next day. */
export function RoundsTab() {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const { data, error, reload } = useTabData(getPrivacyRounds, roundsRefusal);
  const [recording, setRecording] = useState<Round | null>(null);
  const [history, setHistory] = useState<Round | null>(null);
  const [saved, setSaved] = useState(false);

  if (error) {
    return (
      <LoadFailed
        message={error}
        onRetry={() => void reload()}
        testId="rounds-error"
      />
    );
  }
  if (data === null) {
    return <SkeletonList rows={6} label={t('commonLoading')} />;
  }

  const places = data.rounds.flatMap((round) => round.places);
  const inState = (...states: RoundPlace['state'][]) =>
    places.filter((place) => states.includes(place.state)).length;

  const facts = (place: RoundPlace) => (
    <>
      <p style={cfLineStyle}>
        {place.last === null
          ? t('c1rNever')
          : t('c1rLastOn', {
              التاريخ: formatWholeDay(place.last.doneOn, language),
              الاسم: place.last.by ?? t('commonEmptyField'),
            })}{' '}
        {place.last === null ? null : (
          <Badge tone={RESULT_TONE[place.last.result]}>
            {t(RESULT_WORD[place.last.result])}
          </Badge>
        )}
      </p>
      {place.dueOn === null ? null : (
        <p style={cfQuietStyle}>
          {t(place.state === 'LATE' ? 'c1rWasDueOn' : 'c1rDueOn', {
            التاريخ: formatWholeDay(place.dueOn, language),
          })}
        </p>
      )}
    </>
  );

  const card = (round: Round) => {
    const words = ROUND_WORDS[round.kind];
    const needed = round.state === 'LATE' || round.state === 'TODAY';
    return (
      <li
        key={round.kind}
        style={cfCardStyle}
        data-round={round.kind}
        data-state={round.state}
      >
        <div style={cfRowStyle}>
          <h3 style={cfHeadingStyle}>{t(words.name)}</h3>
          <Badge tone={STATE_TONE[round.state]}>
            {t(STATE_WORD[round.state])}
          </Badge>
        </div>
        <p style={cfQuietStyle}>{t(words.about)}</p>
        {round.places.length === 1 ? (
          <div style={cfTightStackStyle}>
            {round.places[0].name === null ? null : (
              <strong>{round.places[0].name}</strong>
            )}
            {facts(round.places[0])}
          </div>
        ) : (
          <ul style={cfListStyle}>
            {round.places.map((place) => (
              <li key={place.id} style={cfListRowStyle} data-place={place.id}>
                <div style={cfTightStackStyle}>
                  <div style={cfRowStyle}>
                    <strong>{place.name}</strong>
                    <Badge tone={STATE_TONE[place.state]}>
                      {t(STATE_WORD[place.state])}
                    </Badge>
                  </div>
                  {facts(place)}
                </div>
              </li>
            ))}
          </ul>
        )}
        {round.state === 'NO_PERIOD' ? (
          <Note tone="neutral">
            {t('c1rNoPeriod')}{' '}
            {hasPermission(user, 'sla.policy.read') ? (
              <Link href="/sla-policies" style={osNoteLinkStyle}>
                {t('c1rOpenDurations')}
              </Link>
            ) : null}
          </Note>
        ) : null}
        <div style={cfRowStyle}>
          <Button
            variant={needed ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => {
              setSaved(false);
              setRecording(round);
            }}
            data-testid={`round-record-${round.kind}`}
          >
            {t('c1rRecord')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setHistory(round)}
            data-testid={`round-history-${round.kind}`}
          >
            {t('c1rHistory')}
          </Button>
        </div>
      </li>
    );
  };

  return (
    <div style={cfStackStyle}>
      <dl style={rrFiguresStyle}>
        <FigureBox term={t('c1rFigureLate')} testId="rounds-late">
          {formatNumber(inState('LATE'), language)}
        </FigureBox>
        <FigureBox term={t('c1rFigureToday')} testId="rounds-today">
          {formatNumber(inState('TODAY'), language)}
        </FigureBox>
        <FigureBox term={t('c1rFigureOnTime')} testId="rounds-on-time">
          {t('c1rOnTimeOf', {
            العدد: formatNumber(inState('COMING', 'TODAY'), language),
            المجموع: formatNumber(places.length, language),
          })}
        </FigureBox>
      </dl>
      {saved ? (
        <Note role="status" data-testid="round-saved">
          {t('c1rRoundSaved')}
        </Note>
      ) : null}
      <ul style={cardsStyle}>{data.rounds.map(card)}</ul>

      {recording ? (
        <RoundPanel
          round={recording}
          onClose={() => setRecording(null)}
          onSaved={() => {
            setRecording(null);
            setSaved(true);
            void reload();
          }}
        />
      ) : null}
      {history ? (
        <RoundHistoryPanel round={history} onClose={() => setHistory(null)} />
      ) : null}
    </div>
  );
}
