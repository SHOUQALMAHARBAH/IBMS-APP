import type {
  BreachClock,
  IncidentReport,
} from '../../lib/compliance-risk/incident-api';

/*
 * MODULE 11 item 10 — what the api sends about a breach's two notices, in the shape the screen
 * reads. A fixture without these fields crashes the panel, so every incident mocked carries them.
 */
const NOT_COUNTED: BreachClock = {
  hours: null,
  dueAt: null,
  givenAt: null,
  standing: 'NOT_COUNTED',
};

type BreachFields = Pick<
  IncidentReport,
  | 'discoveredAt'
  | 'seriousHarmLikely'
  | 'seriousHarmReason'
  | 'notices'
  | 'breachClocks'
  | 'recordNumber'
  | 'reportedByName'
  | 'reporterDepartment'
  | 'reporterDepartmentAr'
  | 'reporterPhone'
  | 'officerToldAt'
  | 'technicalToldAt'
  | 'classifiedInDoubt'
  | 'classificationReason'
  | 'eradicationNote'
  | 'correctiveActions'
>;

/** An incident reported before the hour of discovery was asked for. */
export const NO_DISCOVERY_TIME: BreachFields = {
  discoveredAt: null,
  seriousHarmLikely: null,
  seriousHarmReason: null,
  notices: [],
  breachClocks: {
    state: 'NO_DISCOVERY_TIME',
    people: NOT_COUNTED,
    unit: NOT_COUNTED,
  },
  recordNumber: '2026/3',
  reportedByName: null,
  reporterDepartment: null,
  reporterDepartmentAr: null,
  reporterPhone: null,
  officerToldAt: null,
  technicalToldAt: null,
  classifiedInDoubt: false,
  classificationReason: null,
  eradicationNote: null,
  correctiveActions: null,
};
