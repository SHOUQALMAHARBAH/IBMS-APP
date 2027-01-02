/** The api stamps «v3»; the reader is shown the number, which is the same in both languages. */
export function consentVersionText(stored: string): string {
  return /^v\d/.test(stored) ? stored.slice(1) : stored;
}
