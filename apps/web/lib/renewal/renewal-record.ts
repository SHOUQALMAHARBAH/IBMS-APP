/*
 * MODULE 18 — small helpers of one renewal's record. The shapes and the calls are in
 * `renewal-api.ts`, and the words in `renewal-words.ts`.
 */
import type { TranslationKey } from '../i18n/translations';
import { END_NOTICE_KIND_WORD, NOTICE_CHANNEL_WORD } from './renewal-words';

/** A stored kind in words. An unknown one reads as the end date's, which every policy has. */
export function endNoticeKindWord(kind: string): TranslationKey {
  return kind in END_NOTICE_KIND_WORD
    ? END_NOTICE_KIND_WORD[kind as keyof typeof END_NOTICE_KIND_WORD]
    : END_NOTICE_KIND_WORD.END_DATE;
}

/** A stored channel in words; `null` for one this screen does not know. */
export function noticeChannelWord(channel: string): TranslationKey | null {
  return channel in NOTICE_CHANNEL_WORD
    ? NOTICE_CHANNEL_WORD[channel as keyof typeof NOTICE_CHANNEL_WORD]
    : null;
}

/** `"1234.500"` is an amount; «حسب الجدول» is not. */
export function isAmount(value: string): boolean {
  return /^\d+(\.\d+)?$/.test(value.trim());
}
