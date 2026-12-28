/** Shows a sentence that appeared outside the part of the page on screen, and focuses it. */
export function bringIntoView(node: HTMLElement | null): void {
  if (!node) return;
  node.focus({ preventScroll: true });
  if (typeof node.scrollIntoView === 'function')
    node.scrollIntoView({ block: 'center' });
}
