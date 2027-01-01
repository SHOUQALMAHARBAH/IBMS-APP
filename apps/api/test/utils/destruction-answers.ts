/** PRIV-FRM-10 as the office's default form asks it: what the system cannot know of a destruction. */
export const destructionAnswers = (
  doneOn: string,
  over: Record<string, string> = {},
) =>
  Object.entries({
    f004: 'سرّي جداً',
    f007: 'مسح إلكتروني آمن',
    f010: doneOn,
    f011: 'مقر المكتب، غرفة الخوادم',
    ...over,
  })
    .filter(([, value]) => value !== '')
    .map(([key, value]) => ({ key, value }));
