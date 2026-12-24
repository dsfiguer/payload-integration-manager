import { expect, test, type Page } from '@playwright/test'

import { devUser } from './helpers/credentials.js'
import { siteApi, type Doc, type SiteApi } from './helpers/siteApi.js'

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

const stripeRow = (page: Page, field: string) =>
  page.locator('div.field-type').filter({ has: page.locator(`#field-stripe__${field}`) }).last()

const secretKeyRow = (page: Page) => stripeRow(page, 'secretKey')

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

  test('shows the variable name next to the label, and nothing extra when it is not set', async ({
    page,
  }) => {
    await openStripe(page)
    const row = secretKeyRow(page)
    await expect(row.getByText('Secret key', { exact: true })).toBeVisible()
    // The pop-up with the notes has code too, and is hidden here.
    const visibleCode = row.locator('code').filter({ visible: true })
    await expect(visibleCode).toHaveText('STRIPE_SECRET_KEY')
    await expect(page.locator('#field-stripe__secretKey')).toHaveAccessibleDescription('STRIPE_SECRET_KEY')
    await row.getByRole('button', { name: 'Edit' }).click()
    await expect(row.locator('input[type="password"]')).toHaveAccessibleDescription('STRIPE_SECRET_KEY')

    const rowWithoutVariable = stripeRow(page, 'accountId')
    await expect(rowWithoutVariable.getByText('Account ID', { exact: true })).toBeVisible()
    await expect(rowWithoutVariable.locator('code')).toHaveCount(0)
  })

  test('opens the notes of a field that has them, at the top, and keeps a half-typed value', async ({
    page,
  }) => {
    // Short enough for the notes to scroll.
    await page.setViewportSize({ width: 1280, height: 250 })
    await openStripe(page)
    await expect(page.getByRole('button', { name: /^How to get this/ })).toHaveCount(1)
    const row = secretKeyRow(page)
    await row.getByRole('button', { name: 'Edit' }).click()
    const input = row.locator('input[type="password"]')
    await input.fill('half-typed')

    const openButton = row.getByRole('button', { name: 'How to get this: Secret key' })
    await openButton.click()
    const notes = page.getByRole('dialog', { name: 'Secret key STRIPE_SECRET_KEY' })
    await expect(notes.getByRole('listitem')).toHaveCount(3)
    await expect(notes.getByRole('link', { name: 'API keys' })).toHaveAttribute(
      'href',
      'https://dashboard.stripe.com/apikeys',
    )
    // Focus on the first link or on Close would scroll longer notes down to it.
    await expect(notes.getByRole('heading', { name: /^Secret key/ })).toBeFocused()
    const scroll = await notes.evaluate((dialog) => ({
      canScroll: dialog.scrollHeight > dialog.clientHeight,
      top: dialog.scrollTop,
    }))
    expect(scroll).toEqual({ canScroll: true, top: 0 })

    await page.keyboard.press('Escape')
    await expect(notes).toBeHidden()
    await expect(openButton).toBeFocused()
    await expect(input).toHaveValue('half-typed')
  })
})

declare global {
  interface Window {
    /** Written by the test snippets. */
    customCodeLog?: string[]
  }
}

const logScript = (name: string): string =>
  `<script>(window.customCodeLog = window.customCodeLog || []).push('${name}')</script>`

const customCodeLog = (page: Page): Promise<string[]> =>
  page.evaluate(() => window.customCodeLog ?? [])

/** Lets hydration and effects finish, so that a script running a second time shows up. */
const settle = async (page: Page): Promise<void> => {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(500)
}

const expectLog = async (page: Page, expected: string[]): Promise<void> => {
  await expect.poll(() => customCodeLog(page)).toEqual(expected)
  await settle(page)
  expect(await customCodeLog(page)).toEqual(expected)
}

test.describe('Custom code on the site', () => {
  let api: SiteApi
  const restore: (() => Promise<unknown>)[] = []

  test.beforeEach(async ({ page }) => {
    api = await siteApi(page.request)
  })

  test.afterEach(async () => {
    // Newest first: a page lets go of a snippet before the snippet is deleted.
    for (let undo = restore.pop(); undo; undo = restore.pop()) {
      await undo()
    }
  })

  const addSnippet = async (name: string, placement: string, code: string): Promise<Doc> => {
    const snippet = await api.create('custom-code', { name: `e2e ${name}`, code, placement })
    restore.push(() => api.remove('custom-code', snippet.id))
    return snippet
  }

  test('each site-wide script runs once, in list order, on a full page load', async ({ page }) => {
    await addSnippet('head 2', 'head', logScript('head 2'))
    await addSnippet('bodyStart 2', 'bodyStart', logScript('bodyStart 2'))
    const moved = await addSnippet('bodyEnd 2', 'bodyEnd', logScript('bodyEnd 2'))
    // Moved above the older snippet, so that list order differs from the order of creation.
    const target = await api.findOne('custom-code', 'name', 'End of body snippet')
    await api.moveBefore('custom-code', moved.id, target)

    await page.goto('/home')
    await expectLog(page, [
      'head',
      'head 2',
      'bodyStart',
      'bodyStart 2',
      'embed',
      'bodyEnd 2',
      'bodyEnd',
    ])
  })

  test("an embed's scripts run on a full load and again, in order, after in-site navigation", async ({
    page,
  }) => {
    await page.route('https://cc.example.test/library.js', async (route) => {
      // Slow enough that a script which does not wait for it runs first.
      await new Promise((resolve) => setTimeout(resolve, 300))
      await route.fulfill({
        body: "window.ccLibrary = 'library'; window.customCodeLog.push('library')",
        contentType: 'text/javascript',
      })
    })
    await page.route('https://cc.example.test/blocked.js', (route) =>
      route.fulfill({
        body: "window.customCodeLog.push('blocked')",
        contentType: 'text/javascript',
      }),
    )
    const embed = await addSnippet(
      'embed with a library',
      'embed',
      [
        '<script type="javascript/blocked" src="https://cc.example.test/blocked.js"></script>',
        '<script src="https://cc.example.test/library.js"></script>',
        "<script>window.customCodeLog.push('inline after ' + window.ccLibrary)</script>",
      ].join('\n'),
    )
    const about = await api.findOne('pages', 'slug', 'about')
    await api.update('pages', about.id, {
      layout: [...(about.layout ?? []), { blockType: 'customCode', snippet: embed.id }],
    })
    restore.push(() => api.update('pages', about.id, { layout: about.layout }))

    const embedRuns = ['embed', 'library', 'inline after library']
    await page.goto('/about')
    await expectLog(page, ['head', 'bodyStart', ...embedRuns, 'bodyEnd'])

    // What is logged from here on ran after a navigation, without a new page load.
    const navigate = async (link: string, path: string): Promise<void> => {
      await page.evaluate(() => {
        ;window.customCodeLog?.splice(0)
      })
      await page.getByRole('link', { name: link }).click()
      await page.waitForURL(`**${path}`)
    }
    await navigate('Home', '/home')
    await expectLog(page, ['embed'])
    await navigate('About', '/about')
    await expectLog(page, embedRuns)
  })

  test('what a body script added stays after router.refresh()', async ({ page }) => {
    await addSnippet(
      'widget',
      'bodyStart',
      '<div id="cc-host"></div><script>document.getElementById(\'cc-host\').append(Object.assign(document.createElement(\'p\'), { id: \'cc-added\', textContent: \'added\' }))</script>',
    )
    const home = await api.findOne('pages', 'slug', 'home')
    restore.push(() => api.update('pages', home.id, { title: home.title }))

    await page.goto('/home')
    await settle(page)
    await expect(page.locator('#cc-added')).toHaveText('added')

    // The new title shows that the refresh reached the page.
    await api.update('pages', home.id, { title: 'Home, refreshed' })
    // Next puts its router on `window`; the dev site has no button that refreshes.
    await page.evaluate(() => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      const { next } = window as unknown as { next: { router: { refresh: () => void } } }
      next.router.refresh()
    })
    await expect(page.getByRole('heading', { name: 'Home, refreshed' })).toBeVisible()
    await settle(page)
    await expect(page.locator('#cc-added')).toHaveText('added')
  })
})
