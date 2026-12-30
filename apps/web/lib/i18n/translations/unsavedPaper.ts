// MODULE 8, OWNER DECISION 241/5 — a paper uploaded for a form and not yet saved with it.
//
// ⚠️ FOUR STRINGS ARE THE OWNER'S OWN, byte for byte, and are marked «hers» below. Every other Arabic
// string here was written by the engineer (owner decisions 180 and 191), for the owner to read and
// change.
export const UNSAVED_PAPER = {
  AR: {
    // ── hers: decision 241/5 ──
    unsavedPaperNotSavedYet: 'لم تُحفَظ بعد',
    unsavedPaperSaveWith: 'احفظ مع الورقة',
    unsavedPaperUseIt: 'استعملها',
    unsavedPaperDeleteIt: 'احذفها',

    // ── leaving a form that holds one ──
    unsavedPaperLeaveHeading: 'في النموذج ورقة لم تُحفَظ',
    unsavedPaperLeaveBody:
      'رفعتَ ورقة في هذا النموذج ولم تحفظه بعد. إن خرجتَ بلا حفظ بقيت الورقة بلا سجل.',
    unsavedPaperLeaveSave: 'احفظ',
    unsavedPaperLeaveDelete: 'اخرج واحذف الورقة',
    unsavedPaperLeaveStay: 'ابقَ في النموذج',
    unsavedPaperDeleteError: 'تعذّر حذف الورقة. حاول مرة أخرى.',

    // ── the form opened again from the bell ──
    unsavedPaperOffer: 'ورقة رفعتَها هنا ولم تحفظها:',
    unsavedPaperGone:
      'الورقة التي كانت تنتظر هنا لم تعد موجودة: حُفظت أو حُذفت.',

    // ── the bell and the day home ──
    unsavedPaperNotifWaiting: 'أوراق رفعتَها في نموذج ولم تحفظها',
    unsavedPaperNotifDeletion: 'أوراق لم تُحفَظ ستُحذَف قريباً',
    unsavedPaperHomeAct: 'افتح النموذج',

    // ── «مستندات بلا سجل» ──
    unsavedPaperColDeletion: 'الحذف',
    unsavedPaperKeptByDraft: 'يسمّيها نموذج محفوظ، فلا تُحذَف',
    unsavedPaperNeverDeleted: 'لا يحذفه النظام',

    // ── the office's durations, and the audit trail ──
    slaProcChequeDueAlert: 'التنبيه قبل موعد الشيك',
    slaProcUnsavedPaper: 'حذف ورقة رُفعت في نموذج ولم تُحفَظ معه',
    unsavedPaperAuditKind: 'ورقة لم تُحفَظ مع نموذجها',
  },
  EN: {
    unsavedPaperNotSavedYet: 'Not saved yet',
    unsavedPaperSaveWith: 'Save with the paper',
    unsavedPaperUseIt: 'Use it',
    unsavedPaperDeleteIt: 'Delete it',

    unsavedPaperLeaveHeading: 'This form holds a paper that is not saved',
    unsavedPaperLeaveBody:
      'You uploaded a paper in this form and have not saved it yet. If you leave without saving, the paper stays with no record.',
    unsavedPaperLeaveSave: 'Save',
    unsavedPaperLeaveDelete: 'Leave and delete the paper',
    unsavedPaperLeaveStay: 'Stay in the form',
    unsavedPaperDeleteError: 'The paper could not be deleted. Try again.',

    unsavedPaperOffer: 'A paper you uploaded here and did not save:',
    unsavedPaperGone:
      'The paper that waited here is no longer there: it was saved or deleted.',

    unsavedPaperNotifWaiting: 'Papers you uploaded in a form and did not save',
    unsavedPaperNotifDeletion: 'Unsaved papers, soon to be deleted',
    unsavedPaperHomeAct: 'Open the form',

    unsavedPaperColDeletion: 'Deletion',
    unsavedPaperKeptByDraft: 'A saved form names it, so it is not deleted',
    unsavedPaperNeverDeleted: 'The system does not delete it',

    slaProcChequeDueAlert: 'Alert before the date of a cheque',
    slaProcUnsavedPaper:
      'Deleting a paper uploaded in a form and not saved with it',
    unsavedPaperAuditKind: 'A paper not saved with its form',
  },
} as const;
