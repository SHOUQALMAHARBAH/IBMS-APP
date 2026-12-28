import type { TranslationKey } from '../../lib/i18n/translations';
import type {
  ComplaintChannel,
  ComplaintLevel,
} from '../../lib/customer-service/complaint-api';

/*
 * MODULE 12 items 1 and 2 — a channel and a level are drawn in WORDS, from one table each.
 * ⛔ Never the stored value: `THROUGH_CENTRAL_BANK` on a register a regulator reads is the
 * defect this repository has recorded for every enum it ever printed bare.
 */
export const COMPLAINT_CHANNEL_KEY: Record<ComplaintChannel, TranslationKey> = {
  IN_PERSON: 'm12ChannelInPerson',
  PHONE: 'm12ChannelPhone',
  EMAIL: 'm12ChannelEmail',
  LETTER: 'm12ChannelLetter',
  WEBSITE: 'm12ChannelWebsite',
  THROUGH_INSURER: 'm12ChannelThroughInsurer',
  THROUGH_CENTRAL_BANK: 'm12ChannelThroughCentralBank',
  OTHER: 'm12ChannelOther',
};

export const COMPLAINT_LEVEL_KEY: Record<ComplaintLevel, TranslationKey> = {
  OFFICE: 'm12LevelOffice',
  INSURER: 'm12LevelInsurer',
  CENTRAL_BANK: 'm12LevelCentralBank',
};
