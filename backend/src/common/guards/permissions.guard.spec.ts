import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { PermissionsGuard } from './permissions.guard.js';

function createMockContext(permissions: string[] | null, required: string[] | undefined) {
  const reflector = {
    getAllAndOverride: () => required,
  } as unknown as Reflector;

  const guard = new PermissionsGuard(reflector);
  const context = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({
        user: permissions ? { id: 'u1', permissions } : undefined,
      }),
    }),
  } as unknown as ExecutionContext;

  return { guard, context };
}

describe('PermissionsGuard', () => {
  it('allows access when no permissions are required', () => {
    const { guard, context } = createMockContext(['orders:read'], undefined);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows access when user has all required permissions', () => {
    const { guard, context } = createMockContext(
      ['orders:read', 'orders:approve'],
      ['orders:approve'],
    );
    expect(guard.canActivate(context)).toBe(true);
  });

  it('throws ForbiddenException when user lacks required permission', () => {
    const { guard, context } = createMockContext(['orders:read', 'orders:create'], [
      'orders:approve',
    ]);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});
