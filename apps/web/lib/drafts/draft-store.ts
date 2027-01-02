'use client';

/**
 * UNSAVED TYPING THAT OUTLIVES A SESSION (owner decision 253, ط١٥): on this computer only, locked with a key
 * that only the same person's session is given, and gone after a day.
 *
 * ⛔ Nothing is ever written in the clear: with no key, or in a browser without WebCrypto, nothing is kept.
 */
export const DRAFT_LIFE_MS = 24 * 60 * 60 * 1000;
const PREFIX = 'ibms.draft.';
/** Said on `window` once this person's key is in hand, and whenever his drafts change. */
export const VAULT_OPENED = 'ibms:drafts-open';
export const DRAFTS_CHANGED = 'ibms:drafts-changed';

export interface DraftValue {
  /** The box: its `name`, or its label where it has none. */
  box: string;
  value: unknown;
}

export interface Draft {
  /** Where it was typed, and what the reader calls the place. */
  path: string;
  screen: string;
  form: string;
  savedAt: number;
  values: DraftValue[];
  /** A box he typed in is one that is never kept. */
  withheld: boolean;
}

interface Locked {
  at: number;
  iv: string;
  data: string;
}

interface Vault {
  key: CryptoKey;
  /** Stands for the person in the browser's storage; says nothing about who he is. */
  owner: string;
}

let vault: Vault | null = null;

const toBase64 = (bytes: Uint8Array): string =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
const fromBase64 = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function shortHash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest).slice(0, 12), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

export function draftsArePossible(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof crypto !== 'undefined' &&
    crypto.subtle !== undefined
  );
}

export async function openVault(key: string): Promise<void> {
  if (!draftsArePossible()) return;
  const imported = await crypto.subtle.importKey(
    'raw',
    fromBase64(key),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  );
  vault = { key: imported, owner: await shortHash(key) };
}

export function closeVault(): void {
  vault = null;
}

export function vaultIsOpen(): boolean {
  return vault !== null;
}

/** Everybody's drafts of more than a day, whoever is looking, and whether or not anybody is signed in. */
export function sweepOldDrafts(now = Date.now()): void {
  for (const name of Object.keys(localStorage)) {
    if (!name.startsWith(PREFIX)) continue;
    let at = 0;
    try {
      at = (JSON.parse(localStorage.getItem(name) ?? '') as Locked).at;
    } catch {
      /* not one of ours any more */
    }
    if (!(now - at < DRAFT_LIFE_MS)) localStorage.removeItem(name);
  }
}

async function nameOf(formKey: string, owner: string): Promise<string> {
  return `${PREFIX}${owner}.${await shortHash(formKey)}`;
}

export async function keepDraft(formKey: string, draft: Draft): Promise<void> {
  const open = vault;
  if (!open) return;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    open.key,
    new TextEncoder().encode(JSON.stringify({ ...draft, formKey })),
  );
  const locked: Locked = {
    at: draft.savedAt,
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(data)),
  };
  try {
    localStorage.setItem(
      await nameOf(formKey, open.owner),
      JSON.stringify(locked),
    );
  } catch {
    /* a full or closed storage keeps nothing; the form itself is not touched */
  }
}

export async function forgetDraft(formKey: string): Promise<void> {
  const open = vault;
  if (!open) return;
  localStorage.removeItem(await nameOf(formKey, open.owner));
}

export type KeptDraft = Draft & { formKey: string };

/** This person's drafts, newest first. Another person's are neither counted nor opened. */
export async function keptDrafts(now = Date.now()): Promise<KeptDraft[]> {
  const open = vault;
  if (!open) return [];
  sweepOldDrafts(now);
  const mine: KeptDraft[] = [];
  for (const name of Object.keys(localStorage)) {
    if (!name.startsWith(`${PREFIX}${open.owner}.`)) continue;
    try {
      const locked = JSON.parse(localStorage.getItem(name) ?? '') as Locked;
      const data = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: fromBase64(locked.iv) },
        open.key,
        fromBase64(locked.data),
      );
      mine.push(JSON.parse(new TextDecoder().decode(data)) as KeptDraft);
    } catch {
      localStorage.removeItem(name);
    }
  }
  return mine.sort((a, b) => b.savedAt - a.savedAt);
}
