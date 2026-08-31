import { z } from 'zod';
import { BOOTSTRAP_ADMIN_USERNAME } from '@/lib/db/bootstrap';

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
  // The bootstrap admin signs in with its fixed username; everyone else uses
  // their email. The alias is resolved to the internal placeholder email by
  // the auth service (see login()) — here we only accept the shape.
  email: z.union([
    z.literal(BOOTSTRAP_ADMIN_USERNAME),
    z.string().email('Invalid email format'),
  ]),
  password: z.string().min(1, 'Password is required'),
});

export type LoginInput = z.infer<typeof loginSchema>;
