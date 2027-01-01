/** The durations row that says how long a temporary permission may last. */
export const LONGEST_TEMPORARY_WORKFLOW = 'temporary_permission_longest';

/** PRIV-SOP-03: the database refuses a longer one whatever the office writes in its row. */
export const LONGEST_TEMPORARY_DAYS = 90;

/** The audit row that says somebody looked at the permissions of an employee recorded or moved. */
export const STAFF_ACCESS_LOOK = 'StaffAccessLook';

export const ACCESS_REQUEST_STATES = ['WAITING', 'GRANTED', 'REFUSED'] as const;
