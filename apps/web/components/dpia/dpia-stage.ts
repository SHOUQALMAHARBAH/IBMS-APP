import type { BadgeTone } from '../ui/Badge';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { DpiaStage } from '../../lib/pdpl/dpia-assessment-api';

/** The rows of the form's last table. */
export const DPIA_ROW_COUNT = 6;

export const DPIA_STAGE_LABEL: Record<DpiaStage, TranslationKey> = {
  WRITING: 'm11dDpiaStageWriting',
  SIGNING: 'm11dDpiaStageSigning',
  SIGNED: 'm11dDpiaStageSigned',
};
export const DPIA_STAGE_TONE: Record<DpiaStage, BadgeTone> = {
  WRITING: 'neutral',
  SIGNING: 'warning',
  SIGNED: 'success',
};
