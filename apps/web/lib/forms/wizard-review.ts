/** One filled box of a step, as its reader knows it. */
export interface ReviewedBox {
  key: string;
  label: string;
  value: string;
}
export interface ReviewedStep {
  index: number;
  boxes: ReviewedBox[];
}

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function shownValue(control: Control): string {
  if (control instanceof HTMLSelectElement)
    return control.value === ''
      ? ''
      : (control.selectedOptions[0]?.textContent ?? '').trim();
  if (control instanceof HTMLInputElement && control.type === 'file')
    return Array.from(control.files ?? [], (file) => file.name).join('، ');
  return control.value.trim();
}

/** The filled boxes of every step, in their order. What was ticked in a step stands in one row. */
export function reviewOf(
  root: ParentNode,
  labels: Readonly<Record<string, string>>,
  names: readonly string[],
): ReviewedStep[] {
  return Array.from(root.querySelectorAll('[data-wizard-step]'))
    .map((panel, index) => {
      const boxes: ReviewedBox[] = [];
      const ticked: string[] = [];
      for (const control of Array.from(
        panel.querySelectorAll<Control>('input, select, textarea'),
      )) {
        if (control instanceof HTMLInputElement && control.type === 'checkbox') {
          const word = control.labels?.[0]?.textContent?.trim();
          if (control.checked && word) ticked.push(word);
          continue;
        }
        const label = labels[control.name];
        const value = shownValue(control);
        if (label && value)
          boxes.push({ key: control.name, label, value });
      }
      if (ticked.length > 0)
        boxes.push({
          key: 'ticked',
          label: names[index] ?? '',
          value: ticked.join('، '),
        });
      return { index, boxes };
    })
    .filter((step) => step.boxes.length > 0);
}
