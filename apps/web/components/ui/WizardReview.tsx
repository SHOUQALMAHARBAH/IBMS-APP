'use client';

import { useEffect, useState, type RefObject } from 'react';

import {
  reviewOf,
  type ReviewedStep,
} from '../../lib/forms/wizard-review';
import type { DataAttributes } from './data-attributes';
import { useLanguage } from '../../lib/i18n/language-context';
import { formatDate } from '../../lib/i18n/format';
import { reviewListStyle, reviewStepStyle } from './design-system.styles';

/**
 * What a long registration is about to record, read from the boxes themselves, so a box added to a step
 * is in the summary without anybody listing it here.
 */
export function WizardReview({
  title,
  labels,
  root,
  names,
  ...dataAttributes
}: {
  title: string;
  labels: Readonly<Record<string, string>>;
  root: RefObject<HTMLDivElement | null>;
  names: readonly string[];
} & DataAttributes) {
  const { language } = useLanguage();
  const [steps, setSteps] = useState<ReviewedStep[]>([]);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const read = () => setSteps(reviewOf(node, labels, names));
    read();
    node.addEventListener('input', read);
    node.addEventListener('change', read);
    return () => {
      node.removeEventListener('input', read);
      node.removeEventListener('change', read);
    };
    // The names are written again at every draw and never change while the form stands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, labels]);

  return (
    <section data-testid="wizard-review" {...dataAttributes}>
      <h2>{title}</h2>
      {steps.map((step) => (
        <div key={step.index} style={reviewStepStyle}>
          <h3>{names[step.index]}</h3>
          <dl style={reviewListStyle}>
            {step.boxes.map((box) => (
              <div key={box.key}>
                <dt>{box.label}</dt>
                <dd>
                  <bdi>
                    {/^\d{4}-\d{2}-\d{2}$/.test(box.value)
                      ? formatDate(box.value, language)
                      : box.value}
                  </bdi>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
}
