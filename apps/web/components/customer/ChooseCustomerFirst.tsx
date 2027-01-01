'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { EntitySearch } from '../ui/EntitySearch';
import { PageHeader } from '../ui';
import { SentenceWithLink } from '../ui/SentenceWithLink';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { pageStackStyle } from '../lead/lead.styles';

/**
 * 🔴 A SCREEN THAT NEEDS A CUSTOMER ASKS FOR ONE — WALK FINDING M18, PATTERN ن١٠.
 *
 * What the coordinator read, on four nav items in a row:
 *
 *   > **M18** — «إدارة علاقات العملاء» و«مسوحات المخاطر» و«البيع المتبادل» و«البيع الإضافي»:
 *   > بنود في القائمة تفتح شاشة فارغة تقول «لم يتم اختيار عميل — افتحه من العملاء». **أبواب لا
 *   > تؤدّي.**
 *
 * And the pattern's own name: *«ن١٠ — شاشات في القائمة لا تُستعمَل منها»* — screens in the
 * navigation that cannot be used FROM the navigation.
 *
 * ## ⛔ WHY A PICKER AND NOT AN OFFICE-WIDE LIST
 *
 * Row 16 offers two ends: the screen lists its own records, or it leaves the nav for that role.
 * An office-wide list is the third thing it looks like, and it is a LIST WIDENING — «whose risk
 * surveys may this reader see» is a question decision 170 ruling 1 reserves to the owner, and
 * four of them would be four such questions answered by an engineer in one afternoon.
 *
 * ⟶ THE PRECEDENT IS IN THIS VERY MESSAGE. Walk finding K2 was the same shape — a claims officer
 *   who could not reach a policy — and the answer was a PICKER inside the panel, not a widened
 *   `/policies`. The owner then confirmed that reading for `/policies` itself: *«do not widen the
 *   list, grant nothing»*.
 *
 * ⚠️ AND THE PICKER WIDENS NOTHING EITHER. `EntitySearch kind="customer"` goes through the
 * customer picker route, which already answers with the customers THIS reader may reach — the
 * same decision their own `/customers` makes. A reader who owns no customer finds none here, and
 * that is the truth about their access rather than a defect in this component.
 *
 * ## ⚠️ THE OLD SENTENCE IS KEPT AND DEMOTED, NOT DELETED
 *
 * «لم يتم اختيار عميل — افتحه من العملاء» is true and is still the way to arrive from a customer's
 * own file. ⛔ What was wrong is that it was the ONLY way: a reader standing on the screen was
 * told to go somewhere else and come back. It sits under the picker now, as the second route.
 */
export function ChooseCustomerFirst({
  headingKey,
  introKey,
  /** The screen's own «no customer chosen» sentence — each one names its own records. */
  sentenceKey,
  /** Where the choice goes. The screens all read `?customerId=…`. */
  basePath,
  testId,
}: {
  headingKey: TranslationKey;
  introKey: TranslationKey;
  sentenceKey: TranslationKey;
  basePath: string;
  testId: string;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [customerId, setCustomerId] = useState('');

  return (
    <div style={pageStackStyle} data-choose-customer={testId}>
      <PageHeader title={t(headingKey)} description={t(introKey)} />

      {/*
        ⚠️ THE PICKER IS FIRST AND THE SENTENCE SECOND, which is the whole repair: a reader who
        arrives from the nav can act here. ⛔ The reverse order would read as «you are in the
        wrong place, and here is a box anyway».
      */}
      <EntitySearch
        kind="customer"
        value={customerId}
        onChange={(next) => {
          setCustomerId(next);
          /*
           * ⚠️ NAVIGATION ON CHOICE, not on a second «open» press. The choice IS the act — there
           * is nothing else to fill in — and a button that only repeats what the reader just did
           * is the extra click decision 195 ruling 2 keeps removing.
           */
          if (next)
            router.push(`${basePath}?customerId=${encodeURIComponent(next)}`);
        }}
        label={t('crmCustomerPickerLabel')}
        required={false}
      />

      {/*
        🔴 WALK 2 ROW 2 — «`{link}` مطبوعة كما هي في `/crm` · `/cross-sell` · `/up-sell` ·
        `/risk-profiles`», ON ALL FOUR SCREENS THIS COMPONENT SERVES.

        The four sentences each carry a `{link}` marker, and `SentenceWithLink` — the primitive
        written for exactly this, whose own header explains why the marker cannot be a prefix and a
        suffix key — was never called from here. ⟶ `t(sentenceKey)` rendered the marker as text.

        ⚠️ AND THE OTHER TWO CALLERS OF THE SAME SENTENCES WERE ALWAYS RIGHT: `/needs-assessments/new`
        and `/prospects/new` both go through the primitive. So the dictionary was never wrong and
        neither was the marker — ⛔ the repair is NOT to delete `{link}` from four strings, which
        would break the two screens that render it properly and lose the link on these four.

        ⚠️ THE DESTINATION IS `/customers` AND THE WORD IS `navCustomers`, both already shipped and
        both exactly what `/needs-assessments/new` passes for the same sentence family.
      */}
      <p role="note" data-choose-customer-note={testId}>
        <SentenceWithLink
          sentence={t(sentenceKey)}
          linkLabel={t('navCustomers')}
          onLinkClick={() => router.push('/customers')}
        />
      </p>
    </div>
  );
}
