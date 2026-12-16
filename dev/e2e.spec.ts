import { expect, test, type Page } from '@playwright/test'

import { devUser } from './helpers/credentials.js'

const globalPath = '/admin/globals/integrations'
const typedValue = 'sk_live_typed_in_the_browser'

const login = async (page: Page): Promise<void> => {
  await page.goto('/admin/login')
  await page.getByLabel('Email').fill(devUser.email)
  await page.getByLabel('Password').fill(devUser.password)
  await page.getByRole('button', { name: 'Login' }).click()
  await page.waitForURL((url) => !url.pathname.endsWith('/login'))
}

const openStripe = async (page: Page): Promise<void> => {
  await page.goto(globalPath)
  await page.getByRole('button', { name: 'Stripe', exact: true }).click()
}

const secretKeyRow = (page: Page) =>
  page.locator('div.field-type').filter({ has: page.locator('#field-stripe__secretKey') }).last()

const saveGlobal = async (page: Page): Promise<void> => {
  const saved = page.waitForResponse(
    (response) => response.url().includes('/api/globals/integrations') && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Save', exact: true }).first().click()
  expect((await saved).ok()).toBe(true)
}

test.describe('SecretField', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
  })

  test('Edit, type a value, Save shows "Saved" after reload and the value never appears in the page', async ({
    page,
  }) => {
    await openStripe(page)
    const row = secretKeyRow(page)
    await row.getByRole('button', { name: 'Edit' }).click()
    const input = row.locator('input[type="password"]')
    await expect(input).toBeVisible()
    await input.fill(typedValue)
    await row.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(row.getByText('Saved', { exact: true })).toBeVisible()

    await page.reload()
    await page.getByRole('button', { name: 'Stripe', exact: true }).click()
    await expect(secretKeyRow(page).getByText('Saved', { exact: true })).toBeVisible()
    await expect(secretKeyRow(page).getByRole('button', { name: 'Edit' })).toBeVisible()
    expect(await page.content()).not.toContain(typedValue)
    await expect(page.locator('input[type="password"]')).toHaveCount(0)
  })

  test('Edit then Cancel leaves the form unmodified; Remove saved value then Save shows "Not set"', async ({
    page,
  }) => {
    await openStripe(page)
    let row = secretKeyRow(page)
    if (await row.getByText('Not set', { exact: true }).isVisible()) {
      await row.getByRole('button', { name: 'Edit' }).click()
      await row.locator('input[type="password"]').fill(typedValue)
      await row.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(row.getByText('Saved', { exact: true })).toBeVisible()
    }

    await row.getByRole('button', { name: 'Edit' }).click()
    await row.locator('input[type="password"]').fill('something else')
    await row.getByRole('button', { name: 'Cancel' }).click()
    await expect(row.getByText('Saved', { exact: true })).toBeVisible()
    await expect(row.getByRole('button', { name: 'Edit' })).toBeVisible()
    await expect(row.locator('input[type="password"]')).toHaveCount(0)
    await expect(page.getByText('Leave without saving')).toHaveCount(0)

    await row.getByRole('button', { name: 'Edit' }).click()
    await row.getByRole('button', { name: 'Remove saved value' }).click()
    await expect(row.getByText('Will be removed on save')).toBeVisible()
    await expect(row.getByRole('button', { name: 'Undo' })).toBeVisible()
    await saveGlobal(page)
    await expect(row.getByText('Not set', { exact: true })).toBeVisible()

    await page.reload()
    await page.getByRole('button', { name: 'Stripe', exact: true }).click()
    row = secretKeyRow(page)
    await expect(row.getByText('Not set', { exact: true })).toBeVisible()
  })
})
