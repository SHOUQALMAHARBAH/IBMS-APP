/** The client, a transaction, or the api's scoped one. */
export interface OfficeFormPlanter {
  $queryRaw<T = unknown>(
    query: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<T>;
}

/**
 * OWNER DECISION 249 — the owner's fourteen forms, in one office, from its first day.
 *
 * The forms live in the database (`office_form_defaults`), so a migration, a registration and the seed
 * give the same ones. It may run again: what the office changed is left as it is.
 */
export async function plantOfficeForms(
  client: OfficeFormPlanter,
  organizationId: string,
): Promise<number> {
  const rows = await client.$queryRaw<
    { planted: number }[]
  >`SELECT "plant_office_forms"(${organizationId}) AS "planted"`;
  return Number(rows[0]?.planted ?? 0);
}
