import {
  integrationManager,
  type CustomCodePlacement,
} from '@dsfiguer/payload-integration-manager'
import { CustomCode, CustomCodeEmbed } from '@dsfiguer/payload-integration-manager/rsc'
import type { Payload, Plugin } from 'payload'
import { createElement, Fragment, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { buildTestPayload } from './helpers/buildTestPayload.js'
import { integrations } from './integrations.js'

// A site with a `role` field on its users has it in its generated types.
declare module './payload-types.js' {
  interface User {
    role?: 'admin' | 'editor'
  }
}

// Next is the boundary: `after` holds its callbacks until the test runs them.
const next = vi.hoisted(() => ({
  after: vi.fn<(callback: () => void) => void>(),
  revalidatePath: vi.fn<(path: string, type: string) => void>(),
}))
vi.mock('next/server.js', () => ({ after: next.after }))
vi.mock('next/cache.js', () => ({ revalidatePath: next.revalidatePath }))

const allPlacements: CustomCodePlacement[] = ['head', 'bodyStart', 'bodyEnd', 'embed']
const forbidden = 'You are not allowed to perform this action.'
const notRendered = 'The site does not render this placement.'
const moved = 'A snippet cannot move to or from "Inside a page". Create a new snippet instead.'
const neverCloses =
  'This code has a tag that never closes and would hide the rest of the page. Check that you copied all of it.'
const useInstead = 'Use only script, style, link, meta and noscript, or choose a body placement.'

type SnippetData = {
  code: string
  enabled?: boolean
  name: string
  placement: CustomCodePlacement
}

const collection = 'custom-code'

const open: Payload[] = []

const start = async ({
  disabled = false,
  keepData = false,
  placements = allPlacements,
  plugin,
}: {
  disabled?: boolean
  keepData?: boolean
  placements?: CustomCodePlacement[]
  plugin?: Plugin
} = {}): Promise<Payload> => {
  const payload = await buildTestPayload({
    collections: [{ slug: 'customers', auth: true, fields: [] }],
    plugin:
      plugin ??
      integrationManager({
        customCode: { access: { manage: () => true }, placements },
        disabled,
        integrations,
      }),
    postgresSchema: 'custom_code',
    userFields: [{ name: 'role', type: 'select', options: ['admin', 'editor'] }],
  })
  open.push(payload)
  if (!keepData) {
    await payload.delete({ collection, where: { id: { exists: true } } })
  }
  return payload
}

const create = (payload: Payload, data: SnippetData) => payload.create({ collection, data })

const update = (payload: Payload, id: number | string, data: Partial<SnippetData>) =>
  payload.update({ collection, data, id })

const stored = (payload: Payload, id: number | string) => payload.findByID({ collection, id })

const count = async (payload: Payload) => (await payload.count({ collection })).totalDocs

/** The field errors a save is refused with, empty when it is accepted. */
const refusal = async (save: Promise<unknown>): Promise<{ message: string; path: string }[]> => {
  try {
    await save
  } catch (error) {
    // A `ValidationError` lists its field errors in `data`.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const { data } = error as { data?: { errors: { message: string; path: string }[] } }
    if (!data) {
      throw error
    }
    return data.errors.map(({ message, path }) => ({ message, path }))
  }
  return []
}

const asUser = (user: object | undefined) => ({
  collection: 'custom-code' as const,
  overrideAccess: false,
  user,
})

const markup = (node: ReactNode): string =>
  renderToStaticMarkup(createElement(Fragment, null, node))

const renderSite = async (
  payload: Payload,
  placement: Exclude<CustomCodePlacement, 'embed'>,
): Promise<string> => markup(await CustomCode({ payload, placement }))

const renderEmbed = async (
  payload: Payload,
  snippet: { id: number | string } | number | string,
): Promise<string> => markup(await CustomCodeEmbed({ payload, snippet }))

beforeEach(() => {
  next.after.mockReset()
  next.revalidatePath.mockReset()
})

afterEach(async () => {
  await Promise.all(open.splice(0).map((payload) => payload.destroy()))
})

describe('custom code', () => {
  it('only manage users can create, edit, delete and see versions; visitors cannot read snippets', async () => {
    const payload = await start({
      plugin: integrationManager({
        integrations,
        customCode: {
          access: { manage: ({ req }) => req.user?.role === 'admin' },
          placements: ['head', 'bodyStart', 'bodyEnd', 'embed'],
        },
      }),
    })
    const admin = { id: 1, collection: 'users', role: 'admin' }
    const editor = { id: 2, collection: 'users', role: 'editor' }
    const data = { name: 'Chat', code: '<div>chat</div>', placement: 'bodyEnd' } as const

    const snippet = await payload.create({ ...asUser(admin), data })
    const { id } = snippet
    await payload.update({ ...asUser(admin), data: { name: 'Chat widget' }, id })
    const versions = await payload.findVersions({
      ...asUser(admin),
      where: { parent: { equals: id } },
    })
    expect(versions.totalDocs).toBeGreaterThan(0)

    // An editor can see snippets, to pick one in a page, and nothing more.
    await expect(payload.findByID({ ...asUser(editor), id })).resolves.toMatchObject({ id })
    for (const user of [editor, undefined]) {
      await expect(payload.create({ ...asUser(user), data })).rejects.toThrow(forbidden)
      await expect(
        payload.update({ ...asUser(user), data: { name: 'Taken' }, id }),
      ).rejects.toThrow(forbidden)
      await expect(payload.delete({ ...asUser(user), id })).rejects.toThrow(forbidden)
      await expect(payload.findVersions(asUser(user))).rejects.toThrow(forbidden)
    }
    const anonymous = asUser(undefined)
    await expect(payload.find(anonymous)).rejects.toThrow(forbidden)
    await expect(payload.findByID({ ...anonymous, id })).rejects.toThrow(forbidden)

    await payload.delete({ ...asUser(admin), id })
    expect(await count(payload)).toBe(0)
  })

  it('a snippet that is off, deleted or not an embed renders nothing', async () => {
    const payload = await start()
    const code = '<p>embedded</p>'
    const on = await create(payload, { name: 'On', code, placement: 'embed' })
    const off = await create(payload, { name: 'Off', code, enabled: false, placement: 'embed' })
    const gone = await create(payload, { name: 'Gone', code, placement: 'embed' })
    await payload.delete({ collection, id: gone.id })
    const siteWide = await create(payload, { name: 'Site', code, placement: 'bodyStart' })
    await create(payload, {
      name: 'Off in head',
      code: '<script>off()</script>',
      enabled: false,
      placement: 'head',
    })

    expect(await renderEmbed(payload, on.id)).toContain(code)
    expect(await renderEmbed(payload, { id: on.id })).toContain(code)
    for (const snippet of [off.id, { id: off.id }, gone.id, siteWide.id, { id: siteWide.id }]) {
      expect(await renderEmbed(payload, snippet)).toBe('')
    }
    expect(await renderSite(payload, 'head')).toBe('')
  })

  it('head code with a wrong tag, loose text or an on... attribute is refused, also when only the placement changes', async () => {
    const payload = await start()
    const cases = [
      ['<div></div>', `Head code cannot contain <div>. ${useInstead}`],
      [
        '<script></script> loose words',
        `Head code cannot contain text outside a tag. ${useInstead}`,
      ],
      [
        '<link rel="stylesheet" href="/a.css" onload="go()">',
        'Head code cannot use the onload attribute. Choose a body placement.',
      ],
    ] as const

    for (const [code, message] of cases) {
      const refused = [{ message, path: 'code' }]
      expect(await refusal(create(payload, { name: 'Head', code, placement: 'head' }))).toEqual(
        refused,
      )
      const body = await create(payload, { name: 'Body', code, placement: 'bodyStart' })
      expect(await refusal(update(payload, body.id, { placement: 'head' }))).toEqual(refused)
      expect((await stored(payload, body.id)).placement).toBe('bodyStart')
    }

    const allowed =
      '<!-- tag --> <meta name="a" content="b"> <link rel="preconnect" href="/"> <style>a{}</style> <script></script> <noscript></noscript>'
    expect(
      await refusal(create(payload, { name: 'Fine', code: allowed, placement: 'head' })),
    ).toEqual([])
  })

  it('an unclosed tag is closed; code that cannot be closed is refused, and not rendered after a version restore', async () => {
    const payload = await start()
    const unclosed = await create(payload, {
      name: 'Unclosed',
      code: '<section><b>bold',
      placement: 'bodyStart',
    })
    await create(payload, { name: 'Comment', code: '<!-- never ends', placement: 'bodyStart' })

    const rendered = await renderSite(payload, 'bodyStart')
    expect(rendered).toContain('<section><b>bold</b></section></div>')
    expect(rendered).toContain('<!-- never ends--></div>')

    const openForGood = ['<plaintext>', '<script><!--<script>']
    for (const code of openForGood) {
      const refused = [{ message: neverCloses, path: 'code' }]
      expect(await refusal(create(payload, { name: 'Open', code, placement: 'bodyEnd' }))).toEqual(
        refused,
      )
      expect(await refusal(update(payload, unclosed.id, { code }))).toEqual(refused)
    }

    // A version restore writes to the database without the checks a save makes, as this does.
    const restored = await create(payload, {
      name: 'Restored',
      code: '<p>fine</p>',
      placement: 'bodyEnd',
    })
    const embed = await create(payload, { name: 'Embed', code: '<p>ok</p>', placement: 'embed' })
    for (const { id } of [restored, embed]) {
      await payload.db.updateOne({ collection, data: { code: '<plaintext>' }, id })
      expect((await stored(payload, id)).code).toBe('<plaintext>')
    }
    expect(await renderSite(payload, 'bodyEnd')).toBe('')
    expect(await renderEmbed(payload, embed.id)).toBe('')
  })

  it('a snippet cannot move to or from "Inside a page"', async () => {
    const payload = await start()
    const code = '<script></script>'
    const embed = await create(payload, { name: 'Embed', code, placement: 'embed' })
    const siteWide = await create(payload, { name: 'Site', code, placement: 'head' })
    const refused = [{ message: moved, path: 'placement' }]

    for (const placement of ['head', 'bodyStart', 'bodyEnd'] as const) {
      expect(await refusal(update(payload, embed.id, { placement }))).toEqual(refused)
    }
    expect(await refusal(update(payload, siteWide.id, { placement: 'embed' }))).toEqual(refused)

    for (const placement of ['bodyStart', 'bodyEnd', 'head'] as const) {
      await update(payload, siteWide.id, { placement })
      expect((await stored(payload, siteWide.id)).placement).toBe(placement)
    }
    await update(payload, embed.id, { placement: 'embed', name: 'Still an embed' })
    expect((await stored(payload, embed.id)).placement).toBe('embed')
  })

  it('a removed placement is refused for new snippets; existing ones can still be turned off', async () => {
    const before = await start()
    const code = '<script></script>'
    const old = await create(before, { name: 'Old', code, placement: 'head' })
    const kept = await create(before, { name: 'Kept', code, placement: 'bodyStart' })

    const payload = await start({ keepData: true, placements: ['bodyStart'] })
    const refused = [{ message: notRendered, path: 'placement' }]
    expect(await refusal(create(payload, { name: 'New', code, placement: 'head' }))).toEqual(
      refused,
    )
    expect(await refusal(update(payload, kept.id, { placement: 'bodyEnd' }))).toEqual(refused)

    expect(await refusal(update(payload, old.id, { enabled: false }))).toEqual([])
    expect(await stored(payload, old.id)).toMatchObject({ enabled: false, placement: 'head' })
  })

  it('a save refreshes the site after it commits, and still succeeds outside Next', async () => {
    const payload = await start()
    const pending: (() => void)[] = []
    next.after.mockImplementation((callback: () => void) => {
      pending.push(callback)
    })
    const expectRefreshAfter = async (change: () => Promise<unknown>) => {
      pending.length = 0
      next.revalidatePath.mockClear()
      await change()
      expect(next.revalidatePath).not.toHaveBeenCalled()
      expect(pending.length).toBeGreaterThan(0)
      for (const callback of pending) {
        callback()
      }
      expect(next.revalidatePath).toHaveBeenCalledWith('/', 'layout')
    }
    const data = { name: 'Snippet', code: '<p>a</p>', placement: 'bodyEnd' } as const
    let id: number | string = ''

    await expectRefreshAfter(async () => {
      id = (await create(payload, data)).id
    })
    await expectRefreshAfter(() => update(payload, id, { name: 'Renamed' }))
    await expectRefreshAfter(() => payload.delete({ collection, id }))

    // Outside a Next request `after` throws.
    next.after.mockImplementation(() => {
      throw new Error('`after` was called outside a request scope.')
    })
    const outside = await create(payload, data)
    await update(payload, outside.id, { name: 'Saved by a script' })
    expect((await stored(payload, outside.id)).name).toBe('Saved by a script')
    await payload.delete({ collection, id: outside.id })
    expect(await count(payload)).toBe(0)
  })

  it('disabled: true keeps the collection and renders nothing', async () => {
    const enabled = await start()
    const code = '<script>go()</script>'
    for (const placement of allPlacements) {
      await create(enabled, { name: placement, code, placement })
    }
    const found = await enabled.find({ collection, where: { placement: { equals: 'embed' } } })
    const embedId = found.docs[0]?.id ?? ''
    for (const placement of ['head', 'bodyStart', 'bodyEnd'] as const) {
      expect(await renderSite(enabled, placement)).toContain('go()')
    }
    expect(await renderEmbed(enabled, embedId)).toContain('go()')

    const payload = await start({ disabled: true, keepData: true })
    expect(await count(payload)).toBe(4)
    await create(payload, { name: 'Added while disabled', code, placement: 'head' })
    expect(await count(payload)).toBe(5)
    for (const placement of ['head', 'bodyStart', 'bodyEnd'] as const) {
      expect(await renderSite(payload, placement)).toBe('')
    }
    expect(await renderEmbed(payload, embedId)).toBe('')
  })
})
