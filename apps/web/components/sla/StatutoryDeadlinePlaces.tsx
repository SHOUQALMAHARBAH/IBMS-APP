'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { listStatutoryDeadlinePlaces } from '../../lib/sla/sla-policy-api';
import type { StatutoryDeadlinePlace } from '../../lib/sla/sla-policy-api';
import { legalFigureText } from '../../lib/legal-value/legal-value-unit';
import { Note } from '../ui';
import {
  placeBlockStyle,
  placeLineStyle,
  placeNameStyle,
  placeValueStyle,
} from './statutory-places.styles';

/**
 * 🔴 MODULE 2 §٤.٥ — THE FOUR DEADLINES THE PAPER SAYS «تنزل», ON THE DURATIONS SCREEN.
 * Message 74 row 8.
 *
 * ## ⚠️ WHY THIS IS NOT A SECOND TABLE
 *
 * `/sla-policies` is «مُدَدُ الخدمةِ التي يضعها مكتبك» — decision 138's list of numbers the
 * office DECIDES. These four are the opposite: numbers the office does not decide and may not
 * change. Putting them in the same table would make one list mean two things, and the column
 * that distinguishes them would be the only thing saying so.
 *
 * ⟶ A block ABOVE the list, which is what `ListPage`'s `above` slot is for in its own words —
 *   «readings of the list below rather than a second screen». This is the reading that says
 *   which deadlines the list below may not contain.
 *
 * ## ⛔ AND IT SHOWS WHAT IS **NOT** THERE, WHICH IS THE POINT TODAY
 *
 * Every figure comes from the legal-values table and the OWNER enters it on the provider's
 * screen. Until she does, each place says so by name. ⛔ No default, no placeholder figure, no
 * «—»: a dash on a legal deadline reads as «none», and none is not what is true.
 */
export function StatutoryDeadlinePlaces() {
  const { t, language } = useLanguage();
  const [places, setPlaces] = useState<StatutoryDeadlinePlace[] | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setPlaces(await listStatutoryDeadlinePlaces());
      } catch {
        /*
         * ⛔ SILENT, AND THE BLOCK SIMPLY IS NOT THERE. This is a reading above a list whose own
         * load error the template already reports; a second alarm about a second read would tell
         * a reader the screen is broken when the thing they came for is fine.
         */
        setPlaces([]);
      }
    })();
  }, []);

  if (places === null || places.length === 0) return null;

  return (
    <section style={placeBlockStyle} data-testid="statutory-deadline-places">
      <Note>{t('slapStatutoryIntro')}</Note>
      {places.map((place) => (
        <div key={place.code} style={placeLineStyle} data-place={place.code}>
          <span style={placeNameStyle}>
            {language === 'AR' ? place.nameAr : place.nameEn}
          </span>
          <span style={placeValueStyle}>
            {place.value === null
              ? /*
                 * ⛔ THE SENTENCE, NOT A DASH. «—» on a statutory deadline reads as «there is
                 * none», and what is true is that nobody has entered it yet. One is a fact about
                 * the law and the other is a fact about this database.
                 */
                t('slapStatutoryNotEnteredYet')
              : `${legalFigureText(place.value, place.kind ?? '', language)}${place.article ? ` · ${place.article}` : ''}`}
          </span>
        </div>
      ))}
    </section>
  );
}
