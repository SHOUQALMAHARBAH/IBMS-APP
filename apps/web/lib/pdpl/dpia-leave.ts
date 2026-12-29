/**
 * OWNER DECISION 242/6 — LEAVING THE ASSESSMENT FORM WITH TEXT THAT IS NOT SAVED.
 *
 * Which press on a link leaves the screen. Kept apart from the component so that it is proved
 * without a browser: a press that opens another tab, saves a file, goes to another site or stays on
 * this address leaves nothing, and is never asked about.
 */
export interface LinkPress {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}
export interface PressedLink {
  /** The resolved address, as the browser gives it. */
  href: string;
  target: string;
  download: boolean;
}
export interface Standing {
  origin: string;
  pathname: string;
  search: string;
}

/** The in-app address the press leaves for, or null where it leaves nothing. */
export function leavesFor(
  press: LinkPress,
  link: PressedLink,
  here: Standing,
): string | null {
  if (press.defaultPrevented || press.button !== 0) return null;
  if (press.metaKey || press.ctrlKey || press.shiftKey || press.altKey)
    return null;
  if (link.download || (link.target !== '' && link.target !== '_self'))
    return null;
  let to: URL;
  try {
    to = new URL(link.href, here.origin);
  } catch {
    return null;
  }
  if (to.origin !== here.origin) return null;
  // The same screen: a section of the page or the address it already stands on.
  if (to.pathname === here.pathname && to.search === here.search) return null;
  return `${to.pathname}${to.search}${to.hash}`;
}
