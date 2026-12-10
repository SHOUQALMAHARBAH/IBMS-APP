'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { hasPermission } from '../../../../lib/auth/permissions';
import {
  addInsuranceLine,
  lineEditHasChanges,
  lineNamesAreValid,
  listInsuranceLines,
  updateInsuranceLine,
  type InsuranceLine,
} from '../../../../lib/insurer/insurance-line-api';
import {
  Card,
  ErrorState,
  PageHeader,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { permissionRefusal } from '../../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../../lib/i18n/action-error';

/*
 * THE OFFICE'S OWN ADDITIONS TO THE INSURANCE-LINE VOCABULARY.
 *
 * `POST /insurance-lines` and `PATCH /insurance-lines/:id` both shipped with no web
 * caller, and the POST was invisible to IMPROVEMENTS § 1.44's original measurement
 * because that pass compares PATHS: `GET /insurance-lines` is called by three
 * pickers, so a POST on the same path read as covered. The verb-aware second pass
 * found it (§ 1.65).
 *
 * What that cost: an office could pick from the vocabulary and could neither extend
 * nor correct it. For a broker that means a line of business it actually writes has no
 * entry at all, and every screen that groups by line has nowhere to put that business.
 *
 * WHY /settings, AND WHY GATED ON BOTH WRITE CODES
 * ----------------------------------------------
 * Measured: `insurance-line.create` and `insurance-line.update` are held by
 * OFFICE_ADMINISTRATOR alone, and that role also holds the `insurer.read` the list
 * needs — so the control sits on a screen every holder of its permission can open
 * (§ 1.61). Both codes gate the nav entry, following `/settings/org-units`: a future
 * role holding only one still gets in, and the column it cannot use renders read-only.
 *
 * STANDARD LINES ARE NOT EDITABLE HERE, AND THE SERVER AGREES STRUCTURALLY
 * ---------------------------------------------------------------------
 * `PATCH` resolves through `findOfficeLineById`, so a standard line's id reads as
 * ABSENT rather than forbidden — it is not an office addition. The screen therefore
 * offers the control only where `isStandard` is false, and says why on the rows it
 * does not, because a missing button with no explanation reads as a broken screen.
 */

const muted: CSSProperties = {
  fontSize: '0.8rem',
  color: 'var(--ink-secondary)',
  margin: 0,
};
const fieldStyle: CSSProperties = { display: 'grid', gap: 'var(--space-1)' };

type Draft = { nameEn: string; nameAr: string; category: 'GENERAL' | 'LIFE' };

const EMPTY: Draft = { nameEn: '', nameAr: '', category: 'GENERAL' };

export default function InsuranceLinesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();

  const canCreate = hasPermission(user, 'insurance-line.create');
  const canUpdate = hasPermission(user, 'insurance-line.update');

  const [rows, setRows] = useState<InsuranceLine[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState<Draft>(EMPTY);

  const load = useCallback(async () => {
    try {
      setRows(await listInsuranceLines());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        actionErrorText(err, t, 'lineAdminLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load]);

  const add = useCallback(async () => {
    setBusy(true);
    setActionError(null);
    try {
      await addInsuranceLine(draft);
      setDraft(EMPTY);
      await load();
    } catch (err) {
      // The server's own sentence when it has one: a collision with a standard line
      // and a collision with this office's own addition are different problems.
      setActionError(
        actionErrorText(err, t, 'lineAdminAddError'),
      );
    } finally {
      setBusy(false);
    }
  }, [draft, load, t]);

  const save = useCallback(
    async (id: string) => {
      setBusy(true);
      setActionError(null);
      try {
        await updateInsuranceLine(id, edit);
        setEditingId(null);
        setEdit(EMPTY);
        await load();
      } catch (err) {
        setActionError(
          actionErrorText(err, t, 'lineAdminSaveError'),
        );
      } finally {
        setBusy(false);
      }
    },
    [edit, load, t],
  );

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('lineAdminHeading')}
        description={t('lineAdminIntro')}
      />

      {loadError && (
        <ErrorState title={loadError} />
      )}
      {actionError && (
        <ErrorState title={actionError} data-testid="line-admin-error" />
      )}

      {canCreate ? (
        <section style={{ margin: '1.5rem 0' }} data-testid="line-add-form">
          <h2 style={{ fontSize: '1.05rem' }}>{t('lineAdminAddHeading')}</h2>
          <div
            style={{
              display: 'flex',
              gap: '0.5rem',
              alignItems: 'end',
              flexWrap: 'wrap',
            }}
          >
            <label style={fieldStyle}>
              <span style={{ fontSize: '0.8rem' }}>{t('lineAdminNameEn')}</span>
              <input
                type="text"
                data-testid="line-name-en"
                value={draft.nameEn}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, nameEn: e.target.value }))
                }
              />
            </label>
            <label style={fieldStyle}>
              <span style={{ fontSize: '0.8rem' }}>{t('lineAdminNameAr')}</span>
              <input
                type="text"
                data-testid="line-name-ar"
                value={draft.nameAr}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, nameAr: e.target.value }))
                }
              />
            </label>
            <label style={fieldStyle}>
              <span style={{ fontSize: '0.8rem' }}>
                {t('lineAdminCategory')}
              </span>
              <select
                data-testid="line-category"
                value={draft.category}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    category: e.target.value as 'GENERAL' | 'LIFE',
                  }))
                }
              >
                <option value="GENERAL">
                  {t(ENUM_LABEL.InsuranceLineCategory.GENERAL)}
                </option>
                <option value="LIFE">
                  {t(ENUM_LABEL.InsuranceLineCategory.LIFE)}
                </option>
              </select>
            </label>
            <button
              type="button"
              data-testid="line-add"
              disabled={busy || !lineNamesAreValid(draft)}
              onClick={() => void add()}
            >
              {t('lineAdminAdd')}
            </button>
          </div>
          <p style={{ ...muted, marginTop: '0.4rem', maxWidth: '44rem' }}>
            {t('lineAdminBothNamesNote')}
          </p>
          <p style={{ ...muted, maxWidth: '44rem' }}>
            {t('lineAdminNoCodeNote')}
          </p>
        </section>
      ) : (
        <p style={muted} data-testid="line-admin-readonly">
          {permissionRefusal(t, 'lineAdminRefusalAct', 'insurance-line.create')}
        </p>
      )}

      {rows == null ? (
        loadError ? null : (
          <SkeletonList rows={4} label={t('lineAdminLoading')} />
        )
      ) : (
        <Card padded={false}>
            <Table>
            <thead>
              <tr>
                <Th>{t('lineAdminColName')}</Th>
                <Th>{t('lineAdminColCategory')}</Th>
                <Th>{t('lineAdminColOrigin')}</Th>
                {canUpdate && <Th>{t('lineAdminColActions')}</Th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => (
                <Tr key={l.id} data-testid={`line-${l.id}`}>
                  <Td>
                    {editingId === l.id ? (
                      <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
                        <input
                          type="text"
                          aria-label={t('lineAdminNameEn')}
                          data-testid={`line-edit-en-${l.id}`}
                          value={edit.nameEn}
                          onChange={(e) =>
                            setEdit((d) => ({ ...d, nameEn: e.target.value }))
                          }
                        />
                        <input
                          type="text"
                          aria-label={t('lineAdminNameAr')}
                          data-testid={`line-edit-ar-${l.id}`}
                          value={edit.nameAr}
                          onChange={(e) =>
                            setEdit((d) => ({ ...d, nameAr: e.target.value }))
                          }
                        />
                      </div>
                    ) : (
                      <>
                        {l.nameEn}
                        <div style={muted}>{l.nameAr}</div>
                      </>
                    )}
                  </Td>
                  <Td>
                    {editingId === l.id ? (
                      <select
                        aria-label={t('lineAdminCategory')}
                        data-testid={`line-edit-category-${l.id}`}
                        value={edit.category}
                        onChange={(e) =>
                          setEdit((d) => ({
                            ...d,
                            category: e.target.value as 'GENERAL' | 'LIFE',
                          }))
                        }
                      >
                        <option value="GENERAL">
                          {t(ENUM_LABEL.InsuranceLineCategory.GENERAL)}
                        </option>
                        <option value="LIFE">
                          {t(ENUM_LABEL.InsuranceLineCategory.LIFE)}
                        </option>
                      </select>
                    ) : (
                      /*
                       * 🔴 §3 FINDING 11 — *«شاشة فروع التامين الي بهذا الحساب بتطلع انجليزي في خانة
                       * الفئة»*. This rendered the STORED ENUM — `GENERAL` / `LIFE` — at an Arabic
                       * reader, **four lines from the `<select>` above that translates the
                       * identical two values**. The same shape as `/vendors`' two raw renders.
                       *
                       * ⛔ NO NEW ARABIC: `ENUM_LABEL.InsuranceLineCategory` already carries both.
                       * ⚠️ And a DIRECT lookup rather than `lookupOptional`, which is stronger here
                       * and is a property of the type: `category` is the narrow union
                       * `'GENERAL' | 'LIFE'` and the map is a TOTAL `Record` over it, so a third
                       * category is a compile error rather than a blank cell. `lookupOptional` is
                       * for a column typed `String`, which this is not.
                       */
                      t(ENUM_LABEL.InsuranceLineCategory[l.category])
                    )}
                  </Td>
                  <Td>
                    {l.isStandard ? (
                      <>
                        {t('lineAdminStandard')}
                        {/* The code is shown only for a standard line, because that
                          * is the whole distinction: an office cannot mint one. */}
                        {l.code && <div style={muted}>{l.code}</div>}
                      </>
                    ) : (
                      t('lineAdminOwn')
                    )}
                  </Td>
                  {canUpdate && (
                    <Td>
                      {l.isStandard ? (
                        <span style={muted} data-testid={`line-locked-${l.id}`}>
                          {t('lineAdminStandardLocked')}
                        </span>
                      ) : editingId === l.id ? (
                        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                          <button
                            type="button"
                            data-testid={`line-save-${l.id}`}
                            disabled={busy || !lineEditHasChanges(edit, l)}
                            onClick={() => void save(l.id)}
                          >
                            {t('lineAdminSave')}
                          </button>
                          <button
                            type="button"
                            data-testid={`line-cancel-${l.id}`}
                            onClick={() => {
                              setEditingId(null);
                              setEdit(EMPTY);
                              setActionError(null);
                            }}
                          >
                            {t('lineAdminCancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid={`line-edit-${l.id}`}
                          disabled={busy}
                          onClick={() => {
                            setEditingId(l.id);
                            // PREFILLED FROM THE ROW, unlike the customer
                            // correction: these values are plain text, not masked,
                            // so the current name is what a corrector starts from.
                            setEdit({
                              nameEn: l.nameEn,
                              nameAr: l.nameAr,
                              category: l.category,
                            });
                            setActionError(null);
                          }}
                        >
                          {t('lineAdminEdit')}
                        </button>
                      )}
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </main>
  );
}
