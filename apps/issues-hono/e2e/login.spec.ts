import { test, expect } from '@playwright/test'

// M1 e2e「登录」场景（docs/architecture.md §8）：浏览器端才成立的东西
test.describe('登录', () => {
  test('Bootstrap Admin 以固定登录名登录, 进入项目列表', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('登录名 / Email').fill('admin')
    await page.getByLabel('密码').fill('admin123')
    await page.getByRole('button', { name: '登录' }).click()
    await expect(page).toHaveURL(/\/projects$/)
    await expect(page.getByRole('heading', { name: '项目', exact: true })).toBeVisible()
  })

  test('错误密码回显错误提示, 不进入系统', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('登录名 / Email').fill('admin')
    await page.getByLabel('密码').fill('wrong-password')
    await page.getByRole('button', { name: '登录' }).click()
    await expect(page.getByRole('alert')).toContainText('登录名或密码错误')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('未登录访问受保护页跳转登录页, 登出后回到登录页', async ({ page }) => {
    await page.goto('/projects')
    await expect(page).toHaveURL(/\/login$/)

    await page.getByLabel('登录名 / Email').fill('admin')
    await page.getByLabel('密码').fill('admin123')
    await page.getByRole('button', { name: '登录' }).click()
    await expect(page).toHaveURL(/\/projects$/)

    await page.getByRole('button', { name: '登出' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })
})
