import type { TranslationKey } from '../i18n/translations';
import type { ArchiveRetrievalBasis } from './retention-disposal-api';

/**
 * THE WORD FOR EACH RETRIEVAL BASIS, AND WHAT HAPPENS TO A BASIS WITH NO WORD.
 *
 * The LIST of bases now comes from `GET /retention-archive/bases` — the screen no longer carries a
 * copy of the closed two — and the WORDS stay here, keyed by member. That split is the point: a
 * third basis added server-side appears in the dropdown without a web change, and its label is the
 * only thing that has to be decided.
 *
 * `satisfies` over the union keeps the compile-time half: a third member added to
 * `ArchiveRetrievalBasis` is a build error until it is named. The DECLARED type is a partial map
 * over `string`, which is the runtime truth — the server may send a member this build has never
 * heard of — so the lookup needs no cast to be honest about it.
 */
export const ARCHIVE_BASIS_LABEL: Partial<Record<string, TranslationKey>> = {
  JUDICIAL_REQUEST: 'rdRetrieveBasisJudicial',
  CBJ_AUDIT: 'rdRetrieveBasisCbj',
  AMLU_REQUEST: 'rdRetrieveBasisAmlu',
  OTHER: 'rdRetrieveBasisOther',
} satisfies Record<ArchiveRetrievalBasis, TranslationKey>;

/**
 * WHAT EACH BASIS MEANS — owner decision 45. Her texts, and the shape is HERS rather than one
 * string: a `when` that states the SELECTION CONDITION (which is what actually helps somebody
 * choose, where a definition does not), a `write` saying what goes in the box, and an `example`
 * whose shape is meant to be copied. Her brief's own instruction was to extend the shape rather than
 * cram three parts into one line with separators, and rather than drop the example.
 *
 * `kinds` IS PRESENT ON `OTHER` ALONE and is not padding: that basis lists six kinds before it says
 * what to write, and folding them into `when` would bury the list the list exists to be.
 *
 * Declared `Partial` over `string` and `satisfies` the UNION — the `ARCHIVE_BASIS_LABEL` pattern
 * directly above, and for the same two reasons. A fifth basis added server-side is a build error
 * here until its words are decided, and until then the lookup is honestly empty rather than
 * rendering `undefined` through `t()`, which renders nothing at all.
 */
export const ARCHIVE_BASIS_MEANING: Partial<
  Record<
    string,
    {
      when: TranslationKey;
      kinds?: TranslationKey;
      write: TranslationKey;
      example: TranslationKey;
    }
  >
> = {
  JUDICIAL_REQUEST: {
    when: 'rdRetrieveWhenJudicial',
    write: 'rdRetrieveWriteJudicial',
    example: 'rdRetrieveEgJudicial',
  },
  CBJ_AUDIT: {
    when: 'rdRetrieveWhenCbj',
    write: 'rdRetrieveWriteCbj',
    example: 'rdRetrieveEgCbj',
  },
  AMLU_REQUEST: {
    when: 'rdRetrieveWhenAmlu',
    write: 'rdRetrieveWriteAmlu',
    example: 'rdRetrieveEgAmlu',
  },
  OTHER: {
    when: 'rdRetrieveWhenOther',
    kinds: 'rdRetrieveKindsOther',
    write: 'rdRetrieveWriteOther',
    example: 'rdRetrieveEgOther',
  },
} satisfies Record<
  ArchiveRetrievalBasis,
  {
    when: TranslationKey;
    kinds?: TranslationKey;
    write: TranslationKey;
    example: TranslationKey;
  }
>;
