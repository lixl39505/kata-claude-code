import { test, expect, type Page } from '@playwright/test'

/**
 * e2e「通知流」场景（docs/architecture.md §8, roadmap M5 起可编写）：
 * 通知只经双浏览器上下文成立——member 评论 @Admin → admin 未读角标 →
 * 通知页 → 评论锚点 MPA 跳转（§6 模式 6）→ 标为已读角标消失。
 * 前置数据（用户 / 项目 / 成员 / 票）经 admin 会话的 API 铺设。
 */

async function login(page: Page, loginName: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('登录名 / Email').fill(loginName)
  await page.getByLabel('密码').fill(password)
  await page.getByRole('button', { name: '登录' }).click()
  await expect(page).toHaveURL(/\/projects$/)
}

test.describe('通知流', () => {
  // 双浏览器上下文 + 多次 argon2 登录/建用户, 默认 30s 不够
  test.setTimeout(120_000)

  test('member 评论 @ 提及 → admin 角标 → 锚点跳转 → 已读', async ({ browser }) => {
    const adminContext = await browser.newContext()
    const adminPage = await adminContext.newPage()
    await login(adminPage, 'admin', 'admin123')

    // 前置数据经 admin 会话 API：member 用户 / 项目 / 成员 / Issue
    const memberEmail = `member-${Date.now()}@x.dev`
    const created = await adminPage.request.post('/api/v1/users', {
      data: { name: 'Notifier', email: memberEmail, role: 'MEMBER', password: 'password-8a' },
    })
    expect(created.status()).toBe(201)
    const member = (await created.json()) as { id: string }

    const projectRes = await adminPage.request.post('/api/v1/projects', {
      data: { name: '通知流', key: `notify-${Date.now()}` },
    })
    expect(projectRes.status()).toBe(201)
    const project = (await projectRes.json()) as { id: string; key: string }
    expect(
      (await adminPage.request.post(`/api/v1/projects/${project.id}/members`, { data: { userId: member.id } })).status(),
    ).toBe(201)
    const issueRes = await adminPage.request.post('/api/v1/issues', {
      data: { project: project.id, title: '通知流主票', body: '正文' },
    })
    expect(issueRes.status()).toBe(201)
    const issueNumber = ((await issueRes.json()) as { number: number }).number

    // member 上下文：登录并评论 @Admin
    const memberContext = await browser.newContext()
    const memberPage = await memberContext.newPage()
    await login(memberPage, memberEmail, 'password-8a')
    await memberPage.goto(`/issues/${issueNumber}`)
    await memberPage.getByLabel('发表评论').fill('@Admin 请看这条')
    await memberPage.getByRole('button', { name: '评论', exact: true }).click()
    await expect(memberPage.getByText('@Admin 请看这条')).toBeVisible()

    // admin：导航未读角标出现
    await adminPage.goto('/issues')
    const notifLink = adminPage.locator('.app-nav a[href="/notifications"]')
    await expect(notifLink).toContainText('1')

    // 通知页 → 评论锚点 MPA 跳转（URL 带 #comment-）
    await notifLink.click()
    await expect(adminPage).toHaveURL(/\/notifications$/)
    await expect(adminPage.getByText('评论提及')).toBeVisible()
    await adminPage.getByRole('link', { name: `#${issueNumber}` }).click()
    await expect(adminPage).toHaveURL(new RegExp(`/issues/${issueNumber}#comment-`))
    await expect(adminPage.getByText('@Admin 请看这条')).toBeVisible()

    // 返回通知页标为已读 → 角标消失
    await adminPage.goBack()
    await expect(adminPage).toHaveURL(/\/notifications/)
    await adminPage.getByRole('button', { name: '标为已读', exact: true }).click()
    await expect(adminPage).toHaveURL(/\/notifications$/)
    await expect(notifLink).toHaveText('通知', { timeout: 5000 })
    await adminPage.context().close()
    await memberContext.close()
  })
})
