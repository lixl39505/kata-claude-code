import { z } from 'zod';
import { userRoleSchema } from './auth';

/** Password rules shared by admin creation, resets and self-service change. */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(100, 'Password must be at most 100 characters');

export const userIdParamsSchema = z.object({
  id: z.string().uuid('Invalid user ID'),
});

export type UserIdParamsInput = z.infer<typeof userIdParamsSchema>;

export const updateUserRoleSchema = z.object({
  role: userRoleSchema,
});

export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;

export const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100, 'Name must be at most 100 characters'),
  email: z.string().email('Invalid email format'),
  role: userRoleSchema,
  password: passwordSchema,
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

export const resetUserPasswordSchema = z.object({
  newPassword: passwordSchema,
});

export type ResetUserPasswordInput = z.infer<typeof resetUserPasswordSchema>;

export const changeOwnPasswordSchema = z
  .object({
    oldPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
  })
  .refine((data) => data.oldPassword !== data.newPassword, {
    message: 'The new password must be different from the current one',
    path: ['newPassword'],
  });

export type ChangeOwnPasswordInput = z.infer<typeof changeOwnPasswordSchema>;
