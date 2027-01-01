'use client';

import { useEffect, useState } from 'react';
import {
  ApiError,
  isPermissionRefused,
  registerDeclarationAsker,
  type ActNeedingDeclaration,
} from '../../lib/auth/api-client';
import { permissionNameAr } from '../../lib/admin/permission-names';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import {
  declareVacancyAct,
  getVacancyWindow,
  type VacancyWindowView,
} from '../../lib/staff/office-staff-api';
import {
  Badge,
  Button,
  ErrorState,
  Field,
  Form,
  SkeletonList,
  TextArea,
} from '../ui';
import {
  cfFormStyle,
  cfLineStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { ShellDialog } from '../ui/ShellDialog';
import { TickedSentence } from './form-pieces';
import { POST_LABEL } from './office-staff-words';
import { osArticleStyle } from './office-staff.styles';

/*
 * MODULE 16 item 10 — THE WINDOW BEFORE AN ACT OF THE OFFICE WHILE A POST IS VACANT (CBJ
 * Instructions 9/2026 art. 22/د, decisions 126 and 141/3).
 *
 * One window in the app shell for every act the api stops. The api client asks it, waits, and
 * sends the same request again when it answers `true`; the screen that pressed the act never
 * knows. It warns and records: the act goes on with a written reason and a ticked sentence, and
 * the article, the acknowledgement and «after the term» are the api's own words.
 *
 * ⛔ THE BOX IS NEVER TICKED FOR THE READER, and turning back sends nothing.
 */

interface Asked {
  id: number;
  subject: ActNeedingDeclaration;
  answer: (declared: boolean) => void;
}

const DECLARE_CODE = 'declared-act.staff-vacancy.declare';

/** Each question is its own window; a second one waiting may not empty what is typed in the first. */
let askedSoFar = 0;

export function VacancyWindow() {
  /** Two acts stopped at once are asked one after the other, each for itself. */
  const [queue, setQueue] = useState<readonly Asked[]>([]);

  useEffect(
    () =>
      registerDeclarationAsker(
        (subject) =>
          new Promise<boolean>((resolve) => {
            const asked: Asked = {
              id: (askedSoFar += 1),
              subject,
              answer: (declared) => {
                setQueue((q) => q.filter((entry) => entry !== asked));
                resolve(declared);
              },
            };
            setQueue((q) => [...q, asked]);
          }),
      ),
    [],
  );

  const current = queue[0];
  if (current === undefined) return null;
  return (
    <DeclarationDialog
      key={current.id}
      subject={current.subject}
      onAnswer={current.answer}
    />
  );
}

function DeclarationDialog({
  subject,
  onAnswer,
}: {
  subject: ActNeedingDeclaration;
  onAnswer: (declared: boolean) => void;
}) {
  const { t, language } = useLanguage();
  const [view, setView] = useState<VacancyWindowView | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refused = (err: unknown): string | null =>
    isPermissionRefused(err)
      ? t('m16oWinForbidden', { الصلاحية: permissionNameAr(DECLARE_CODE) })
      : null;

  useEffect(() => {
    let live = true;
    getVacancyWindow(subject)
      .then((next) => {
        if (!live) return;
        // The post was covered in the meantime: nothing to declare, the act goes on.
        if (next.needed) setView(next);
        else onAnswer(true);
      })
      .catch((err: unknown) => {
        if (live) {
          setBlocked(
            refused(err) ?? actionErrorText(err, t, 'm16oWinLoadError'),
          );
        }
      });
    return () => {
      live = false;
    };
    // Asked once per act: the dialog is keyed by its subject and holds what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function declare() {
    setBusy(true);
    setError(null);
    try {
      await declareVacancyAct(subject, {
        reason: reason.trim(),
        acknowledged,
      });
      onAnswer(true);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === 'VACANCY_DECLARATION_NOT_NEEDED'
      ) {
        onAnswer(true);
        return;
      }
      setBusy(false);
      setError(refused(err) ?? actionErrorText(err, t, 'm16oActionError'));
    }
  }

  return (
    <ShellDialog
      heading={t('m16oWinHeading')}
      busy={busy}
      onClose={() => onAnswer(false)}
      testId="vacancy-window"
      data-act={subject.act}
    >
      {blocked !== null ? (
        <>
          <ErrorState title={blocked} data-testid="vacancy-window-blocked" />
          <div>
            <Button
              variant="secondary"
              onClick={() => onAnswer(false)}
              data-testid="vacancy-window-close"
            >
              {t('m16oWinClose')}
            </Button>
          </div>
        </>
      ) : view === null ? (
        <SkeletonList rows={3} label={t('commonLoading')} />
      ) : (
        <>
          <div style={cfRowStyle}>
            <strong>{t('m16oWinActName', { العمل: view.actNameAr })}</strong>
            {view.afterTheTermNotice ? (
              <Badge tone="danger" data-testid="vacancy-window-after-term">
                {view.afterTheTermNotice}
              </Badge>
            ) : null}
          </div>
          <ul style={cfListStyle} data-testid="vacancy-window-posts">
            {(view.vacancies ?? []).map((v) => (
              <li key={v.id} style={cfLineStyle} data-vacancy={v.id}>
                <strong>{t(POST_LABEL[v.post])}</strong>
                {' — '}
                {t('m16oVacantSince', {
                  التاريخ: formatDate(v.vacantSince, language),
                })}
                {v.formerName ? (
                  <>
                    {'، '}
                    {t('m16oFormerHeld', { الاسم: v.formerName })}
                  </>
                ) : null}
              </li>
            ))}
          </ul>
          <div style={cfTightStackStyle}>
            <span style={cfQuietStyle}>
              {t('m16oWinArticle', { المادة: view.articleRef })}
            </span>
            <p style={osArticleStyle} data-testid="vacancy-window-article">
              {view.articleText}
            </p>
          </div>
          {error === null ? null : (
            <ErrorState title={error} data-testid="vacancy-window-error" />
          )}
          <Form
            labels={{
              reason: t('m16oWinReason'),
              acknowledged: t('m16oWinAckMissing'),
            }}
            style={cfFormStyle}
            onValidSubmit={() => void declare()}
          >
            <Field
              label={t('m16oWinReason')}
              name="reason"
              required
              hint={t('m16oWinReasonHint')}
            >
              {(props) => (
                <TextArea
                  {...props}
                  name="reason"
                  dir="auto"
                  rows={3}
                  required
                  minLength={10}
                  maxLength={2000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  data-testid="vacancy-window-reason"
                />
              )}
            </Field>
            <TickedSentence
              name="acknowledged"
              refusal={t('m16oWinAckMissing')}
              checked={acknowledged}
              onChange={setAcknowledged}
              testId="vacancy-window-acknowledge"
            >
              {view.acknowledgementText}
            </TickedSentence>
            <div style={cfRowStyle}>
              <Button
                type="submit"
                variant="primary"
                loading={busy}
                data-testid="vacancy-window-go"
              >
                {t('m16oWinGo')}
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => onAnswer(false)}
                data-testid="vacancy-window-back"
              >
                {t('m16oWinBack')}
              </Button>
            </div>
          </Form>
        </>
      )}
    </ShellDialog>
  );
}
