import { describe, expect, it, vi } from 'vitest';
import { PermissionRepository } from './permission.repository';

describe('the roles that allowed one person to do both halves', () => {
  it('keeps an original role by its machine name and an office’s own role by the name the office gave it', async () => {
    const findMany = vi
      .fn()
      .mockResolvedValue([
        { role: { id: 'a', name: 'COMPLIANCE_OFFICER', nameAr: 'الالتزام' } },
        { role: { id: 'b', name: 'MONEY_DESK', nameAr: 'محاسب المكتب' } },
      ]);
    const repo = new PermissionRepository({
      client: { rolePermission: { findMany } },
    } as never);
    await expect(
      repo.findRolesGrantingCode(['a', 'b'], 'refund.approve'),
    ).resolves.toEqual([
      { id: 'a', name: 'COMPLIANCE_OFFICER' },
      { id: 'b', name: 'محاسب المكتب' },
    ]);
  });
});
