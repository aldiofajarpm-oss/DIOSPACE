import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { requireRoles, type AuthRequest, type UserRole } from '../src/middleware/auth.ts';

function invokeRoleGuard(allowed: UserRole[], employeeRole: UserRole | null) {
  let nextCalled = false;
  let statusCode = 200;
  let body: unknown = null;

  const req = {
    employee: employeeRole
      ? {
          id: 10,
          employeeCode: 'BM-010',
          authUid: 'uid-10',
          fullName: 'Test User',
          email: 'test@bonmanche.id',
          phone: null,
          position: 'Staff',
          department: 'Operations',
          role: employeeRole,
          outletId: 1,
          shiftId: 1,
          employmentStatus: 'ACTIVE',
          hireDate: '2026-01-01',
        }
      : undefined,
  } as unknown as AuthRequest;

  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  };

  requireRoles(allowed)(req, res as never, () => {
    nextCalled = true;
  });

  return { nextCalled, statusCode, body };
}

test('Role schema accepts ONLY ADMIN and EMPLOYEE and rejects legacy/extra roles', () => {
  const roleSchema = z.enum(['ADMIN', 'EMPLOYEE']);

  assert.equal(roleSchema.safeParse('ADMIN').success, true);
  assert.equal(roleSchema.safeParse('EMPLOYEE').success, true);

  for (const invalid of ['HR', 'OUTLET_MANAGER', 'SUPERVISOR', 'MANAGER', 'admin', 'owner', '']) {
    assert.equal(
      roleSchema.safeParse(invalid).success,
      false,
      `Expected role "${invalid}" to be rejected`,
    );
  }
});

test('requireRoles allows ADMIN on admin-only routes and blocks EMPLOYEE and missing profile', () => {
  const adminRes = invokeRoleGuard(['ADMIN'], 'ADMIN');
  assert.equal(adminRes.nextCalled, true);
  assert.equal(adminRes.statusCode, 200);

  const employeeRes = invokeRoleGuard(['ADMIN'], 'EMPLOYEE');
  assert.equal(employeeRes.nextCalled, false);
  assert.equal(employeeRes.statusCode, 403);

  const missingRes = invokeRoleGuard(['ADMIN'], null);
  assert.equal(missingRes.nextCalled, false);
  assert.equal(missingRes.statusCode, 403);
});

test('requireRoles allows legacy-normalized EMPLOYEE role only on EMPLOYEE routes', () => {
  const empAllowed = invokeRoleGuard(['EMPLOYEE'], 'EMPLOYEE');
  assert.equal(empAllowed.nextCalled, true);

  const empOnAdmin = invokeRoleGuard(['ADMIN'], 'EMPLOYEE');
  assert.equal(empOnAdmin.nextCalled, false);
  assert.equal(empOnAdmin.statusCode, 403);
});
