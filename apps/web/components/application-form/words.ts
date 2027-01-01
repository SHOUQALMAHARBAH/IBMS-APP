import { hasPermission } from '../../lib/auth/permissions';
import type {
  ApplicationKind,
  FilledFormState,
} from '../../lib/application-forms/application-forms-api';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { BadgeTone } from '../ui/Badge';

export const KIND_LABEL: Record<ApplicationKind, TranslationKey> = {
  NEW: 'c1aKindNew',
  RENEWAL: 'c1aKindRenewal',
  CHANGE: 'c1aKindChange',
  CANCELLATION: 'c1aKindCancellation',
};
export const STATE_LABEL: Record<FilledFormState, TranslationKey> = {
  DRAFT: 'c1aStateDraft',
  COMPLETE: 'c1aStateComplete',
  SIGNED: 'c1aStateSigned',
  CANCELLED: 'c1aStateCancelled',
};
export const STATE_TONE: Record<FilledFormState, BadgeTone> = {
  DRAFT: 'warning',
  COMPLETE: 'info',
  SIGNED: 'success',
  CANCELLED: 'neutral',
};

export const READ_CODE = 'office-application.read';
export const FILL_CODE = 'office-application.fill';
/** Whoever fills an application reads it. */
export const mayReadApplications = (
  user: Parameters<typeof hasPermission>[0],
) => hasPermission(user, READ_CODE) || hasPermission(user, FILL_CODE);

/** Whoever checks a sample opens an application that was drawn into one; the api refuses any other. */
export const CHECK_CODE = 'privacy-round.record';

export const applicationAddress = (id: string) =>
  `/insurance-applications/forms/${id}`;
