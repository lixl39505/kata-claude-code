import { z } from 'zod';
import { userRoleSchema } from './auth';

export const userIdParamsSchema = z.object({
  id: z.string().uuid('Invalid user ID'),
});

export type UserIdParamsInput = z.infer<typeof userIdParamsSchema>;

export const updateUserRoleSchema = z.object({
  role: userRoleSchema,
});

export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
