import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'
import { insertUser, setupDb } from '../db/testing.ts'
import { projectMembers, users } from '../db/schema.ts'
import type { UserRow } from './auth.ts'
import { addMember, archiveProject, createProject, getProject, listMembers, listProjects, removeMember } from './projects.ts'
import { createIssue, patchIssue } from './issues.ts'
import { softDeleteUser } from './users.ts'
import { AppError } from '../lib/errors.ts'

function assertCode(error: unknown, code: string): boolean {
  assert.equal((error as AppError).code, code)
  return true
}

async function setup() {
  const db = await setupDb()
  const admin = (await db.select().from(users).where(eq(users.email, 'admin')))[0]!
  return { db, admin }
}

async function createProjectAs(db: Parameters<typeof createProject>[0], actor: UserRow, key = 'alpha') {
  return createProject(db, actor, { name: `项目 ${key}`, key, description: `${key} 的描述` })
}

// ---------- createProject ----------

test('createProject: ADMIN 创建成功, 创建者自动成为 Owner 成员', async () => {
  const { db, admin } = await setup()
  const project = await createProjectAs(db, admin)
  assert.equal(project.key, 'alpha')
  assert.equal(project.archived, false)
  const memberships = await db.select().from(projectMembers).where(eq(projectMembers.projectId, project.id))
  assert.equal(memberships.length, 1)
  assert.equal(memberships[0]!.userId, admin.id)
  assert.equal(memberships[0]!.owner, true)
})

test('createProject: 非 ADMIN → FORBIDDEN, key 重复 → CONFLICT', async () => {
  const { db, admin } = await setup()
  const member = await insertUser(db, { role: 'MEMBER' })
  await assert.rejects(createProjectAs(db, member), (error) => assertCode(error, 'FORBIDDEN'))
  await createProjectAs(db, admin)
  await assert.rejects(createProjectAs(db, admin), (error) => assertCode(error, 'CONFLICT'))
})

// ---------- listProjects ----------

test('listProjects: ADMIN 见全部, MEMBER 仅所属, archived 过滤缺省 false', async () => {
  const { db, admin } = await setup()
  const member = await insertUser(db, { role: 'MEMBER' })
  const alpha = await createProjectAs(db, admin, 'alpha')
  await createProjectAs(db, admin, 'beta')
  const archived = await createProjectAs(db, admin, 'gone')
  await archiveProject(db, admin, archived.id)
  await addMember(db, admin, alpha.id, member.id)

  const adminView = await listProjects(db, admin, { page: 1, perPage: 20, offset: 0 }, false)
  assert.equal(adminView.total, 2, '缺省不含已归档')
  const adminAll = await listProjects(db, admin, { page: 1, perPage: 20, offset: 0 }, 'all')
  assert.equal(adminAll.total, 3)

  const memberView = await listProjects(db, member, { page: 1, perPage: 20, offset: 0 }, 'all')
  assert.equal(memberView.total, 1, 'MEMBER 仅见所属')
  assert.equal(memberView.items[0]!.id, alpha.id)
})

// ---------- getProject ----------

test('getProject: ADMIN 任意, 成员可见, 非成员与不存在 → NOT_FOUND', async () => {
  const { db, admin } = await setup()
  const member = await insertUser(db, { role: 'MEMBER' })
  const outsider = await insertUser(db, { role: 'VIEWER' })
  const project = await createProjectAs(db, admin)
  await addMember(db, admin, project.id, member.id)

  assert.equal((await getProject(db, admin, project.id)).id, project.id, 'ADMIN 不受成员关系限制')
  assert.equal((await getProject(db, member, project.id)).id, project.id)
  await assert.rejects(getProject(db, outsider, project.id), (error) => assertCode(error, 'NOT_FOUND'))
  await assert.rejects(getProject(db, admin, 'no-such-id'), (error) => assertCode(error, 'NOT_FOUND'))
})

// ---------- archiveProject ----------

test('archiveProject: ADMIN 单向归档; 非 ADMIN 403; 不存在 404', async () => {
  const { db, admin } = await setup()
  const member = await insertUser(db, { role: 'MEMBER' })
  const project = await createProjectAs(db, admin)
  await assert.rejects(archiveProject(db, member, project.id), (error) => assertCode(error, 'FORBIDDEN'))
  const archived = await archiveProject(db, admin, project.id)
  assert.equal(archived.archived, true)
  await assert.rejects(archiveProject(db, admin, 'no-such-id'), (error) => assertCode(error, 'NOT_FOUND'))
})

// ---------- members ----------

test('listMembers: 可见项目列出成员（Owner 在前）, 非成员访问 → NOT_FOUND', async () => {
  const { db, admin } = await setup()
  const member = await insertUser(db, { role: 'MEMBER' })
  const outsider = await insertUser(db, { role: 'MEMBER' })
  const project = await createProjectAs(db, admin)
  await addMember(db, admin, project.id, member.id)

  const list = await listMembers(db, member, project.id, { page: 1, perPage: 20, offset: 0 })
  assert.equal(list.total, 2)
  assert.equal(list.items[0]!.user.id, admin.id, 'Owner 排在首位')
  assert.equal(list.items[0]!.owner, true)
  assert.equal(list.items[1]!.user.id, member.id)
  assert.equal(list.items[1]!.owner, false)
  await assert.rejects(listMembers(db, outsider, project.id, { page: 1, perPage: 20, offset: 0 }), (error) =>
    assertCode(error, 'NOT_FOUND'),
  )
})

test('addMember: ADMIN 添加成员, owner 可设; 重复 CONFLICT; 用户/项目不存在 404; 非 ADMIN 403', async () => {
  const { db, admin } = await setup()
  const member = await insertUser(db, { role: 'MEMBER' })
  const viewer = await insertUser(db, { role: 'VIEWER' })
  const project = await createProjectAs(db, admin)

  const added = await addMember(db, admin, project.id, member.id, false)
  assert.equal(added.id, member.id)
  await addMember(db, admin, project.id, viewer.id, true)
  const memberships = await db.select().from(projectMembers).where(eq(projectMembers.projectId, project.id))
  const viewerRow = memberships.find((m) => m.userId === viewer.id)!
  assert.equal(viewerRow.owner, true, 'owner 参数生效')

  await assert.rejects(addMember(db, admin, project.id, member.id), (error) => assertCode(error, 'CONFLICT'))
  await assert.rejects(addMember(db, admin, project.id, 'no-user'), (error) => assertCode(error, 'NOT_FOUND'))
  await assert.rejects(addMember(db, admin, 'no-project', member.id), (error) => assertCode(error, 'NOT_FOUND'))
  await assert.rejects(addMember(db, member, project.id, member.id), (error) => assertCode(error, 'FORBIDDEN'))
})

test('removeMember: 正常移除; 最后一名 Owner 保护; 多 Owner 可移除其一; 非成员 404', async () => {
  const { db, admin } = await setup()
  const member = await insertUser(db, { role: 'MEMBER' })
  const project = await createProjectAs(db, admin)
  await addMember(db, admin, project.id, member.id)

  await assert.rejects(removeMember(db, admin, project.id, admin.id), (error) =>
    assertCode(error, 'FORBIDDEN'),
  '最后一名 Owner 不可移除')
  await removeMember(db, admin, project.id, member.id)
  const after = await db.select().from(projectMembers).where(eq(projectMembers.projectId, project.id))
  assert.equal(after.length, 1)
  await assert.rejects(removeMember(db, admin, project.id, member.id), (error) => assertCode(error, 'NOT_FOUND'))

  const owner2 = await insertUser(db, { role: 'ADMIN' })
  const project2 = await createProjectAs(db, admin, 'beta')
  await addMember(db, admin, project2.id, owner2.id, true)
  await removeMember(db, admin, project2.id, owner2.id)
  assert.equal(
    (await db.select().from(projectMembers).where(eq(projectMembers.projectId, project2.id))).length,
    1,
    '多 Owner 时可移除其一',
  )
})

test('removeMember: 成员存在未关闭 Issue 时不可移除, 关闭后可移除（M2 规则 × M3 数据补强）', async () => {
  const { db, admin } = await setup()
  const member = await insertUser(db, { role: 'MEMBER' })
  const project = await createProjectAs(db, admin)
  await addMember(db, admin, project.id, member.id)
  const created = await createIssue(db, admin, {
    projectId: project.id,
    title: '占着坑',
    body: '',
    priority: 'MEDIUM',
    assignee: member.id,
  })
  await assert.rejects(removeMember(db, admin, project.id, member.id), (error) =>
    assertCode(error, 'FORBIDDEN'),
  '存在未关闭 Issue 不可移除')
  await patchIssue(db, admin, created.issue.number, { state: 'CLOSED' })
  await removeMember(db, admin, project.id, member.id)
  assert.equal(await db.select().from(projectMembers).where(eq(projectMembers.projectId, project.id)).then((rows) => rows.length), 1)
})

test('softDeleteUser: 删除用户同时清理 Project 成员关系（requirements「用户管理」）', async () => {
  const { db, admin } = await setup()
  const member = await insertUser(db, { role: 'MEMBER' })
  const project = await createProjectAs(db, admin)
  await addMember(db, admin, project.id, member.id)
  await softDeleteUser(db, admin, member.id)
  const left = await db
    .select()
    .from(projectMembers)
    .where(eq(projectMembers.userId, member.id))
  assert.equal(left.length, 0)
})
