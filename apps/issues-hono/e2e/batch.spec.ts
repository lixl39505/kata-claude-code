import { test, expect, type Page } from '@playwright/test'

/**
 * e2e「批量操作」场景（docs/architecture.md §8 四条之一, roadmap M6 收官）：
 * 浏览器端才成立的语义——勾选行 → 工具栏批量 → 单一交换区结果回显（§6 模式 5）:
 * MEMBER 批量关闭自己负责的票全量成功; 非负责票逐条校验失败回显（FORBIDDEN）;
 * 批量重开恢复 OPEN。前置数据经 admin 会话 API 铺设。
 */

async function login(page: Page, loginName: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('登录名 / Email').fill(loginName)
  await page.getByLabel('密码').fill(password)
  await page.getByRole('button', { name: '登录' }).click()
  await expect(page).toHaveURL(/\/projects$/)
}

test.describe('批量操作', () => {
  test.setTimeout(120_000)

  test('member 批量关闭 / 逐条失败回显 / 批量重开', async ({ browser }) => {
    const adminContext = await browser.newContext()
    const adminPage = await adminContext.newPage()
    await login(adminPage, 'admin', 'admin123')

    // 前置数据: member / 项目 / 成员 / 三张票（两张指派 member, 一张指派 admin）
    const memberEmail = `batcher-${Date.now()}@x.dev`
    const created = await adminPage.request.post('/api/v1/users', {
      data: { name: 'Batcher', email: memberEmail, role: 'MEMBER', password: 'password-8a' },
    })
    expect(created.status()).toBe(201)
    const member = (await created.json()) as { id: string }

    const projectRes = await adminPage.request.post('/api/v1/projects', {
      data: { name: '批量操作', key: `batch-${Date.now()}` },
    })
    expect(projectRes.status()).toBe(201)
    const project = (await projectRes.json()) as { id: string }
    expect(
      (await adminPage.request.post(`/api/v1/projects/${project.id}/members`, { data: { userId: member.id } })).status(),
    ).toBe(201)

    const issueNumbers: number[] = []
    for (const title of ['批量甲', '批量乙']) {
      const res = await adminPage.request.post('/api/v1/issues', {
        data: { project: project.id, title, body: '', assignee: member.id },
      })
      expect(res.status()).toBe(201)
      issueNumbers.push(((await res.json()) as { number: number }).number)
    }
    const adminIssueRes = await adminPage.request.post('/api/v1/issues', {
      data: { project: project.id, title: 'Admin 负责票', body: '', assignee: 'me' },
    })
    expect(adminIssueRes.status()).toBe(201)
    const adminIssueNumber = ((await adminIssueRes.json()) as { number: number }).number

    // member 浏览器: 勾选自己负责的两张 → 批量关闭全量成功
    const memberContext = await browser.newContext()
    const memberPage = await memberContext.newPage()
    await login(memberPage, memberEmail, 'password-8a')
    await memberPage.goto('/issues')

    for (const number of issueNumbers) {
      await memberPage.getByRole('row', { name: new RegExp(`#${number} `) }).getByRole('checkbox').check()
    }
    await memberPage.getByRole('button', { name: '关闭所选' }).click()
    await expect(memberPage.getByText('批量操作完成：成功 2 条')).toBeVisible()
    for (const number of issueNumbers) {
      await expect(memberPage.getByRole('row', { name: new RegExp(`#${number} `) })).toContainText('CLOSED')
    }

    // 勾选 admin 负责票 → 逐条校验: 失败项回显 FORBIDDEN, 不回滚成功项
    await memberPage.getByRole('row', { name: new RegExp(`#${adminIssueNumber} `) }).getByRole('checkbox').check()
    await memberPage.getByRole('button', { name: '关闭所选' }).click()
    await expect(memberPage.getByText(new RegExp(`失败 1 条（#${adminIssueNumber} FORBIDDEN）`))).toBeVisible()
    // 非负责票未被关闭
    await expect(memberPage.getByRole('row', { name: new RegExp(`#${adminIssueNumber} `) })).toContainText('OPEN')

    // 批量重开自己负责的两张 → 恢复 OPEN
    for (const number of issueNumbers) {
      await memberPage.getByRole('row', { name: new RegExp(`#${number} `) }).getByRole('checkbox').check()
    }
    await memberPage.getByRole('button', { name: '重开所选' }).click()
    await expect(memberPage.getByText('批量操作完成：成功 2 条')).toBeVisible()
    for (const number of issueNumbers) {
      await expect(memberPage.getByRole('row', { name: new RegExp(`#${number} `) })).toContainText('OPEN')
    }

    await memberContext.close()
    await adminContext.close()
  })
})
