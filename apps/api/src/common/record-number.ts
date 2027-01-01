/** «2026/3» — the office's own number for the record, one series a year. */
export function recordNumberOf(row: {
  serialYear: number | null;
  serialNumber: number | null;
}): string | null {
  return row.serialYear === null || row.serialNumber === null
    ? null
    : `${row.serialYear}/${row.serialNumber}`;
}
