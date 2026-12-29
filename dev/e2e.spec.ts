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
    await expect(page.getByRole('button', { name: /^How to acquire/ })).toHaveCount(2)
    await expect(stripeRow(page, 'accountId').getByRole('button', { name: /^How to acquire/ })).toHaveCount(0)
    const row = secretKeyRow(page)
    await row.getByRole('button', { name: 'Edit' }).click()
    const input = row.locator('input[type="password"]')
    await input.fill('half-typed')

    const openButton = row.getByRole('button', { name: 'How to acquire: Secret key' })
    await openButton.click()
    const notes = page.getByRole('dialog', { name: 'Secret key STRIPE_SECRET_KEY' })
    await expect(notes.getByRole('listitem')).toHaveCount(3)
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

  test('shows the official link, then the notes, then their date', async ({ page }) => {
    await openStripe(page)
    await page.getByRole('button', { name: 'How to acquire: Secret key' }).click()
    const popUp = page.getByRole('dialog')
    await expect(popUp.getByRole('link', { name: 'Official instructions' })).toHaveAttribute(
      'href',
      'https://docs.stripe.com/keys',
    )
    await expect(popUp).toHaveText(
      /Official instructions \(docs\.stripe\.com\).*Log in to the Stripe dashboard.*Written on December 23, 2026\. The company may have changed these steps since\. If they don’t match, follow the official instructions\./s,
    )
  })

  test('shows no date with only a link, and says who to ask with only notes', async ({ page }) => {
    await openStripe(page)
    await page.getByRole('button', { name: 'How to acquire: Webhook secret' }).click()
    const popUp = page.getByRole('dialog')
    await expect(popUp.getByRole('link', { name: 'Official instructions' })).toBeVisible()
    await expect(popUp).not.toContainText('Written on')
    await popUp.getByRole('button', { name: 'Close' }).click()

    await page.getByRole('button', { name: 'Mailchimp', exact: true }).click()
    await page.getByRole('button', { name: 'How to acquire: Server prefix' }).click()
    await expect(popUp).toContainText(
      'Written on December 23, 2026. These steps may have changed since. If they don’t match, ask the people who run this site.',
    )
    await expect(popUp).not.toContainText('fficial instructions')
  })

  test('marks, edits, shows the original and restores it, without saving the page', async ({
    page,
  }) => {
    const pageSaves: string[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().split('?')[0]?.endsWith('/globals/integrations')) {
        pageSaves.push(request.url())
      }
    })
    await openStripe(page)
    const row = stripeRow(page, 'webhookSecret')
    const openButton = row.getByRole('button', { name: 'How to acquire: Webhook secret' })
    const popUp = page.getByRole('dialog')
    const mark = row.getByText('Marked as out of date', { exact: true }).first()
    const press = (name: string) => popUp.getByRole('button', { name, exact: true }).click()

    await openButton.click()
    await press('Mark as out of date')
    await expect(popUp).toContainText(`Marked as out of date by ${devUser.email} on `)
    await press('Close')
    await expect(mark).toBeVisible()

    await openButton.click()
    await press('Edit instructions')
    await popUp.getByLabel('Steps').fill('1. Open **Webhooks**.\n2. Choose Reveal.')
    // Closing by accident keeps the text.
    await page.keyboard.press('Escape')
    await expect(popUp).toBeHidden()
    await openButton.click()
    await expect(popUp.getByLabel('Steps')).toHaveValue('1. Open **Webhooks**.\n2. Choose Reveal.')
    const link = popUp.getByLabel('Link to the official instructions')
    await link.fill('https://docs.stripe.com/webhooks/signature')
    await link.press('Enter')
    await expect(popUp.getByRole('listitem')).toHaveText(['Open Webhooks.', 'Choose Reveal.'])
    await expect(popUp).toContainText(`Edited on this site by ${devUser.email} on `)
    await press('Close')
    await expect(mark).toBeHidden()

    // The fields of a tab are unmounted when another tab opens.
    await page.getByRole('button', { name: 'Mailchimp', exact: true }).click()
    await page.getByRole('button', { name: 'Stripe', exact: true }).click()
    await openButton.click()
    await expect(popUp.getByRole('listitem')).toHaveCount(2)

    await press('Show the original')
    const official = popUp.getByRole('link', { name: 'Official instructions' })
    await expect(official).toHaveAttribute('href', 'https://docs.stripe.com/webhooks')
    await press('Restore the original')
    await press('Delete the edited ones')
    // The original was marked, so the mark is back with it.
    await expect(popUp).toContainText('Marked as out of date')
    await expect(popUp.getByRole('listitem')).toHaveCount(0)
    await press('Remove the mark')
    await expect(popUp).not.toContainText('Marked as out of date')
    await page.reload()
    await expect(openButton).toBeVisible()
    await expect(mark).toBeHidden()
    expect(pageSaves).toEqual([])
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

test('hides the content language menu on its own pages, where nothing is translated', async ({
  page,
}) => {
  const languageMenu = page.locator('.app-header__localizer')
  await login(page)
  await page.goto('/admin/collections/pages')
  await expect(languageMenu).toBeVisible()

  await openStripe(page)
  await expect(secretKeyRow(page)).toBeVisible()
  await expect(languageMenu).toBeHidden()

  await page.goto('/admin/collections/custom-code')
  await expect(page.getByRole('heading', { name: 'Custom code' })).toBeVisible()
  await expect(languageMenu).toBeHidden()

  await page.goto('/admin/collections/custom-code/create')
  await expect(page.locator('#field-name')).toBeVisible()
  await expect(languageMenu).toBeHidden()
})
