/**
 * Tests for the user validators (lib/validators/users.ts)
 * and the shared userRoleSchema (lib/validators/auth.ts).
 */

import {
  userRoleSchema,
  registerSchema,
} from '@/lib/validators/auth';
import {
  userIdParamsSchema,
  updateUserRoleSchema,
} from '@/lib/validators/users';

describe('userRoleSchema', () => {
  it('accepts the three legal roles', () => {
    expect(userRoleSchema.parse('ADMIN')).toBe('ADMIN');
    expect(userRoleSchema.parse('MEMBER')).toBe('MEMBER');
    expect(userRoleSchema.parse('VIEWER')).toBe('VIEWER');
  });

  it('rejects anything else', () => {
    expect(userRoleSchema.safeParse('OTHER').success).toBe(false);
    expect(userRoleSchema.safeParse('admin').success).toBe(false); // case-sensitive
    expect(userRoleSchema.safeParse('').success).toBe(false);
    expect(userRoleSchema.safeParse(null).success).toBe(false);
  });
});

describe('registerSchema', () => {
  it('does not accept a role field (roles are server-controlled)', () => {
    const result = registerSchema.safeParse({
      email: 'a@example.com',
      password: 'password123',
      name: 'A',
      role: 'ADMIN',
    });

    // Zod strips unknown keys by default — the parsed output must never
    // carry a role the client tried to inject
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).not.toHaveProperty('role');
    }
  });
});

describe('userIdParamsSchema', () => {
  it('accepts a uuid', () => {
    expect(
      userIdParamsSchema.safeParse({
        id: '11111111-1111-4111-8111-111111111111',
      }).success
    ).toBe(true);
  });

  it('rejects non-uuid ids', () => {
    expect(userIdParamsSchema.safeParse({ id: 'abc' }).success).toBe(false);
  });
});

describe('updateUserRoleSchema', () => {
  it('accepts a legal role', () => {
    expect(updateUserRoleSchema.parse({ role: 'VIEWER' })).toEqual({
      role: 'VIEWER',
    });
  });

  it('rejects an illegal role', () => {
    expect(updateUserRoleSchema.safeParse({ role: 'SUPERUSER' }).success).toBe(false);
    expect(updateUserRoleSchema.safeParse({}).success).toBe(false);
  });
});
