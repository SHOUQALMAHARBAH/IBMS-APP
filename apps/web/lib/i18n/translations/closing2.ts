/**
 * THE CLOSING STAGE, SECOND PART — the rest of what the owner asked for and was not done (owner decision 253).
 *
 * Every Arabic sentence here is the engineer's (owner decisions 180 and 191) and is registered in
 * `docs/arabic-written-by-engineer.md`, except `c2ExtSentence`, which is the owner's own (decision 200/5).
 */
export const CLOSING_2 = {
  AR: {
    // Owner decision 137 — what a duration was, under it.
    c2DurWas: 'كانت {المدة} حتى {التاريخ}، غيّرها {الاسم}.',
    c2DurWasNoName: 'كانت {المدة} حتى {التاريخ}.',
    c2DurStopped: 'كانت {المدة} حتى {التاريخ}، أوقفها {الاسم}.',
    c2DurSince: 'تسري منذ {التاريخ}. ما بدأ قبله يبقى على مدته.',
    c2DurSinceBeginning: 'منذ البداية',
    c2DurOlder: 'كل ما سبق ({العدد})',
    c2DurChain: 'المدد السابقة: {المدة}',
    c2DurStopNote:
      'ما بدأ قبل الإيقاف يبقى على مدته، وما يبدأ بعده لا مدة له حتى تفعّلها.',
    c2DrDurationClosed: 'هذه مدة سابقة انتهت، ولا تُعدَّل. عدّل المدة السارية.',
    // Owner decision 200 ruling 5, her own words.
    c2ExtSentence: 'المهلة امتدّت بعطلة أعلنها المكتب',
  },
  EN: {
    c2DurWas: 'It was {المدة} until {التاريخ}, changed by {الاسم}.',
    c2DurWasNoName: 'It was {المدة} until {التاريخ}.',
    c2DurStopped: 'It was {المدة} until {التاريخ}, stopped by {الاسم}.',
    c2DurSince:
      'In force since {التاريخ}. What began before keeps its own duration.',
    c2DurSinceBeginning: 'From the beginning',
    c2DurOlder: 'Everything before it ({العدد})',
    c2DurChain: 'Earlier durations: {المدة}',
    c2DurStopNote:
      'What began before it was stopped keeps its duration, and what begins after has none until you activate it.',
    c2DrDurationClosed:
      'This is an earlier duration that has ended, and it is not edited. Edit the one in force.',
    c2ExtSentence: 'The deadline was extended by a holiday the office declared',
  },
} as const;
