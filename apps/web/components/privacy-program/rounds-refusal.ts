import { permissionRefusal } from '../../lib/i18n/permission-refusal';
import type { TabRefusal } from '../regulatory-returns/shared';

export const roundsRefusal: TabRefusal = (t) =>
  permissionRefusal(t, 'c1rRoundsRefusal', 'privacy-round.record');
