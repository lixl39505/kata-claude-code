/**
 * Tests for the UI permission helpers (lib/ui/permissions.ts).
 * Display-only rules mirroring the backend RBAC (task-039 model).
 */

import {
  isAdmin,
  isViewer,
  canWriteInProject,
  canChangeIssueState,
  canEditIssue,
  canDeleteComment,
  ROLE_LABELS,
} from '@/lib/ui/permissions';
import type { CurrentUser } from '@/lib/api/auth';

function makeUser(role: CurrentUser['role']): CurrentUser {
  return {
    id: 'user-1',
    email: 'current@example.com',
    name: 'Current User',
    role,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('lib/ui/permissions', () => {
  describe('canEditIssue', () => {
    it('allows ADMIN to edit any issue', () => {
      expect(
        canEditIssue(makeUser('ADMIN'), { createdById: 'user-999' })
      ).toBe(true);
    });

    it('allows MEMBER to edit only issues they created', () => {
      const member = makeUser('MEMBER');
      expect(canEditIssue(member, { createdById: 'user-1' })).toBe(true);
      expect(canEditIssue(member, { createdById: 'user-2' })).toBe(false);
    });

    it('never allows VIEWER (or signed-out)', () => {
      expect(canEditIssue(makeUser('VIEWER'), { createdById: 'user-1' })).toBe(
        false
      );
      expect(canEditIssue(null, { createdById: 'user-1' })).toBe(false);
    });
  });

  describe('canDeleteComment', () => {
    it('allows ADMIN to delete any comment', () => {
      expect(
        canDeleteComment(makeUser('ADMIN'), { authorId: 'user-999' })
      ).toBe(true);
    });

    it('allows MEMBER to delete only their own comments', () => {
      const member = makeUser('MEMBER');
      expect(canDeleteComment(member, { authorId: 'user-1' })).toBe(true);
      expect(canDeleteComment(member, { authorId: 'user-2' })).toBe(false);
    });

    it('never allows VIEWER (or signed-out)', () => {
      expect(
        canDeleteComment(makeUser('VIEWER'), { authorId: 'user-1' })
      ).toBe(false);
      expect(canDeleteComment(null, { authorId: 'user-1' })).toBe(false);
    });
  });

  describe('existing helpers stay intact (regression)', () => {
    it('exposes role predicates, write access and state rules', () => {
      expect(isAdmin(makeUser('ADMIN'))).toBe(true);
      expect(isViewer(makeUser('VIEWER'))).toBe(true);

      expect(canWriteInProject(makeUser('ADMIN'), false)).toBe(true);
      expect(canWriteInProject(makeUser('MEMBER'), true)).toBe(true);
      expect(canWriteInProject(makeUser('MEMBER'), false)).toBe(false);
      expect(canWriteInProject(makeUser('VIEWER'), true)).toBe(false);

      expect(
        canChangeIssueState(makeUser('MEMBER'), { assigneeId: 'user-1' })
      ).toBe(true);
      expect(
        canChangeIssueState(makeUser('MEMBER'), { assigneeId: 'user-2' })
      ).toBe(false);

      expect(ROLE_LABELS.ADMIN).toBe('Admin');
      expect(ROLE_LABELS.MEMBER).toBe('Member');
      expect(ROLE_LABELS.VIEWER).toBe('Viewer');
    });
  });
});
