import { test, expect, type Page } from '@playwright/test'

/**
 * e2e「验收流程 6 步」场景（docs/architecture.md §8, requirements「验收流程」）：
 * 六步全程走浏览器 UI 轨——Admin 建项目 → Member 建 Issue → 指派负责人 →
 * 状态变更（OPEN → CLOSED）→ Admin 重开（CLOSED → OPEN）→ 审计可溯。
 * 第 2 步指定 MEMBER、第 5 步指定 ADMIN, 故会话按步骤切换。
 * server 与库跨 spec 共享且并行写入 → 断言一律以唯一名 / issue 编号圈定行。
 */

async function login(page: Page, loginName: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('登录名 / Email').fill(loginName)
  await page.getByLabel('密码').fill(password)
  await page.getByRole('button', { name: '登录' }).click()
  await expect(page).toHaveURL(/\/projects$/)
}

async function logout(page: Page) {
  await page.getByRole('button', { name: '登出' }).click()
  await expect(page).toHaveURL(/\/login$/)
}

test.describe('验收流程 6 步', () => {
  // 多次 argon2 登录 / 建用户, 默认 30s 不够（同 notifications.spec）
  test.setTimeout(120_000)

  test('建项目 → 建 Issue → 指派 → 关闭 → 重开 → 审计可溯', async ({ page }) => {
    const stamp = Date.now()
    const projectName = `验收流程-${stamp}`
    const projectKey = `accept-${stamp}`
    const memberName = 'Acceptor'
    const memberEmail = `acceptor-${stamp}@x.dev`
    const memberPassword = 'password-8a'
    const issueTitle = `验收票-${stamp}`

    // ── 第 1 步: Admin 创建项目
    await login(page, 'admin', 'admin123')
    await page.getByLabel('Name').fill(projectName)
    await page.getByLabel('Key（唯一标识）').fill(projectKey)
    await page.getByRole('button', { name: '创建' }).click()
    const projectLink = page.getByRole('link', { name: projectName })
    await expect(projectLink).toBeVisible()

    // 前置（均在 requirements 审计清单内）: Admin 建 MEMBER 用户, 经项目详情页拉入项目
    await page.goto('/users')
    await page.getByLabel('Name').fill(memberName)
    await page.getByLabel('Email').fill(memberEmail)
    await page.getByLabel('Role').selectOption('MEMBER')
    await page.getByLabel('密码（不少于 8 字符）').fill(memberPassword)
    await page.getByRole('button', { name: '创建' }).click()
    const userRow = page.locator('tbody tr').filter({ hasText: memberEmail })
    await expect(userRow).toBeVisible()
    const memberId = (await userRow.locator('form[action*="/delete"]').getAttribute('action'))!
      .match(/\/users\/([^/]+)\/delete/)![1]

    await page.goto('/projects')
    await projectLink.click()
    await page.getByLabel('添加成员').selectOption({ label: `${memberName}（${memberEmail}）` })
    await page.getByRole('button', { name: '添加成员' }).click()
    const memberRow = page.locator('tbody tr').filter({ hasText: memberEmail })
    await expect(memberRow).toBeVisible()
    const removeAction = (await memberRow.locator('form[action*="/remove"]').getAttribute('action'))!
    expect(removeAction).toContain(memberId)

    // ── 第 2 步: Member 创建 Issue
    await logout(page)
    await login(page, memberEmail, memberPassword)
    await page.goto('/issues')
    await page.getByRole('link', { name: '新建 Issue' }).click()
    await page.getByLabel('项目').selectOption({ label: `${projectName}（${projectKey}）` })
    await page.getByLabel('标题').fill(issueTitle)
    await page.getByLabel('描述（markdown 原文, 服务端不解析）').fill('验收流程第 2 步创建。')
    await page.getByRole('button', { name: '创建' }).click()
    await page.waitForURL(/\/issues\/\d+$/)
    const issueNumber = Number(page.url().match(/\/issues\/(\d+)$/)?.[1])
    const badge = page.locator('.issue-header .badge')
    await expect(badge).toHaveText('OPEN')

    // ── 第 3 步: 指派负责人（Member 认领）
    await page.getByLabel('指派给').selectOption({ label: '我（认领）' })
    await page.getByRole('button', { name: '指派' }).click()
    await expect(page.getByRole('button', { name: '解除指派' })).toBeVisible()

    // ── 第 4 步: 状态变更 OPEN → CLOSED（closeReason COMPLETED）
    await page.getByLabel('关闭原因').selectOption('COMPLETED')
    await page.getByRole('button', { name: '关闭' }).click()
    await expect(badge).toHaveText('CLOSED · COMPLETED')

    // ── 第 5 步: Admin 重开 CLOSED → OPEN（重开自动清空 closeReason）
    await logout(page)
    await login(page, 'admin', 'admin123')
    await page.goto('/issues')
    await page.getByRole('link', { name: issueTitle }).click()
    await page.getByRole('button', { name: '重开' }).click()
    await expect(badge).toHaveText('OPEN')

    // ── 第 6 步: 审计可溯（各步动作按 requirements 审计清单留痕, 操作者可辨）
    await page.goto('/audit-logs')
    const rows = page.locator('tbody tr')
    await expect(rows.filter({ hasText: 'USER_CREATED' }).filter({ hasText: memberEmail })).toHaveCount(1)
    await expect(rows.filter({ hasText: 'PROJECT_MEMBER_ADDED' }).filter({ hasText: memberId })).toHaveCount(1)
    const issueRows = rows.filter({ hasText: `issue#${issueNumber}` })
    await expect(issueRows.filter({ hasText: 'ISSUE_CREATED' })).toHaveCount(1)
    await expect(issueRows.filter({ hasText: 'ISSUE_ASSIGNEE_CHANGED' }).filter({ hasText: memberId })).toHaveCount(1)
    await expect(
      issueRows.filter({ hasText: 'ISSUE_STATE_CHANGED' }).filter({ hasText: '"to":"CLOSED"' }).filter({ hasText: memberName }),
    ).toHaveCount(1)
    await expect(
      issueRows.filter({ hasText: 'ISSUE_STATE_CHANGED' }).filter({ hasText: '"to":"OPEN"' }).filter({ hasText: '"closeReason":null' }),
    ).toHaveCount(1)
  })
})
