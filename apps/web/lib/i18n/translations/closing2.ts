/**
 * THE CLOSING STAGE, SECOND PART — what was still not done of the owner's requests (owner decision 253).
 *
 * Every Arabic sentence here is the engineer's (owner decisions 180 and 191) and is registered in
 * `docs/arabic-written-by-engineer.md`.
 */
export const CLOSING_2 = {
  AR: {
    // ط٢٠٢ — a package that leaves by hand is locked
    c2ZipHeading: 'كلمة سر الملف',
    c2ZipFileIs: 'نزل على جهازك ملف مقفل:',
    c2ZipSendApart:
      'أرسل الملف بالبريد، وأرسل كلمة السر بطريقة أخرى: بالهاتف أو برسالة على الجوال. لا تكتبها في البريد نفسه.',
    c2ZipOnce:
      'تظهر هذه الكلمة مرة واحدة، ولا يحفظها النظام. إن ضاعت نزّل الملف من جديد وخذ كلمة جديدة.',
    c2ZipOpensWith:
      'إن لم يفتح الملف عند الشركة فلتفتحه ببرنامج لفك الضغط، لأن بعض الأجهزة لا تفتح الملفات المقفلة وحدها.',
    c2ZipCopy: 'انسخ الكلمة',
    c2ZipCopied: 'نُسخت الكلمة.',
    c2ZipNotCopied: 'لم تُنسخ الكلمة. ظلّلها وانسخها بيدك.',
    c2ZipDone: 'أخذت الكلمة',
    c2ZipClaimOpen: 'تنزيل أوراق المطالبة للشركة',
    c2ZipClaimIntro:
      'تنزل الأوراق التي تختارها في ملف واحد مقفل بكلمة سر، وفيه قائمة بأسمائها.',
    c2ZipClaimGo: 'نزّل الملف المقفل',
    c2ZipClaimError: 'لم ينزل الملف. حاول مرة أخرى.',
    c2DrPackageNeedsPaper: 'اختر ورقة واحدة على الأقل لترسلها للشركة.',
    c2DrPackageTooLarge:
      'الأوراق التي اخترتها أكبر مما يحمله البريد. نزّلها على ملفين، بعضها في كل ملف.',
  },
  EN: {
    c2ZipHeading: 'The password of the file',
    c2ZipFileIs: 'A locked file was saved on your computer:',
    c2ZipSendApart:
      'Send the file by e-mail, and the password by another way: by telephone or a text message. Do not write it in the same e-mail.',
    c2ZipOnce:
      'The password is shown once and the system does not keep it. If it is lost, download the file again and take a new one.',
    c2ZipOpensWith:
      'If the file does not open at the company, let them open it with an unzipping program: some computers do not open locked files by themselves.',
    c2ZipCopy: 'Copy the password',
    c2ZipCopied: 'The password was copied.',
    c2ZipNotCopied: 'The password was not copied. Select it and copy it yourself.',
    c2ZipDone: 'I have the password',
    c2ZipClaimOpen: "Download the claim's papers for the company",
    c2ZipClaimIntro:
      'The papers you choose are saved in one file locked with a password, with a list of their names inside.',
    c2ZipClaimGo: 'Download the locked file',
    c2ZipClaimError: 'The file was not downloaded. Try again.',
    c2DrPackageNeedsPaper: 'Choose at least one paper to send to the company.',
    c2DrPackageTooLarge:
      'The papers you chose are larger than an e-mail carries. Download them as two files, some in each.',
  },
} as const;
