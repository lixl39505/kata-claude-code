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
  passwordSchema,
  createUserSchema,
  resetUserPasswordSchema,
  changeOwnPasswordSchema,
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

describe('passwordSchema', () => {
  it('accepts an 8+ character password', () => {
    expect(passwordSchema.safeParse('admin123').success).toBe(true);
    expect(passwordSchema.safeParse('a-very-long-password').success).toBe(true);
  });

  it('rejects empty or too-short passwords', () => {
    expect(passwordSchema.safeParse('').success).toBe(false);
    expect(passwordSchema.safeParse('1234567').success).toBe(false);
  });
});

describe('createUserSchema', () => {
  const valid = {
    name: 'New User',
    email: 'new@example.com',
    role: 'MEMBER' as const,
    password: 'admin123',
  };

  it('accepts a complete payload', () => {
    expect(createUserSchema.parse(valid)).toEqual(valid);
  });

  it('rejects an illegal role, bad email, empty name or short password', () => {
    expect(createUserSchema.safeParse({ ...valid, role: 'SUPERUSER' }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...valid, email: 'not-an-email' }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...valid, name: '  ' }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...valid, password: 'short' }).success).toBe(false);
  });
});

describe('resetUserPasswordSchema', () => {
  it('requires a compliant new password', () => {
    expect(resetUserPasswordSchema.safeParse({ newPassword: 'admin123' }).success).toBe(true);
    expect(resetUserPasswordSchema.safeParse({ newPassword: 'short' }).success).toBe(false);
    expect(resetUserPasswordSchema.safeParse({}).success).toBe(false);
  });
});

describe('changeOwnPasswordSchema', () => {
  it('accepts a change with both passwords', () => {
    expect(
      changeOwnPasswordSchema.parse({ oldPassword: 'admin123', newPassword: 'next-password' })
    ).toEqual({ oldPassword: 'admin123', newPassword: 'next-password' });
  });

  it('rejects a missing old password', () => {
    expect(
      changeOwnPasswordSchema.safeParse({ oldPassword: '', newPassword: 'next-password' }).success
    ).toBe(false);
  });

  it('rejects an identical new password', () => {
    expect(
      changeOwnPasswordSchema.safeParse({ oldPassword: 'admin123', newPassword: 'admin123' }).success
    ).toBe(false);
  });
});
