import { z } from 'zod';

/**
 * System-level user role.
 * Single source of truth for the role enum (DB / services / API / UI all
 * derive from this).
 */
export const userRoleSchema = z.enum(['ADMIN', 'MEMBER', 'VIEWER']);

export type UserRole = z.infer<typeof userRoleSchema>;

export const registerSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(100, 'Password too long'),
  name: z.string().min(1, 'Name is required').max(100, 'Name too long'),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

export type LoginInput = z.infer<typeof loginSchema>;
