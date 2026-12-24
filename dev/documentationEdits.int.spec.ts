import {
  defineIntegrations,
  integrationManager,
  type IntegrationManagerOptions,
} from '@dsfiguer/payload-integration-manager'
import type { Config, Payload } from 'payload'
import { createLocalReq } from 'payload'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { DocumentationResponse, DocumentationState } from '../src/documentationEdits.js'
import { buildTestPayload } from './helpers/buildTestPayload.js'

const field = 'stripe.secretKey'
const jane = { email: 'jane@example.test', password: 'test' }
const originalUrl = 'https://docs.example.test/keys'
const refusedAsOutdated = 'Someone else changed these instructions in the meantime.'
const open: Payload[] = []

// Every config here has the same fields: Payload asks to confirm a schema push that drops a column.
const declare = (notes: string, writtenOn = '2026-12-23') =>
  defineIntegrations({
    stripe: {
      fields: {
        accountId: {},
        secretKey: { documentation: { notes, url: originalUrl, writtenOn } },
      },
    },
  })

const start = async (options: Partial<IntegrationManagerOptions> = {}): Promise<Payload> => {
  const payload = await buildTestPayload({
    pluginOptions: { integrations: declare('1. Open the dashboard.'), ...options },
  })
  open.push(payload)
  return payload
}

type Answer = { body: unknown; status: number }

const call = async (
  payload: Payload,
  method: 'get' | 'post',
  { body, isLoggedOut = false }: { body?: object; isLoggedOut?: boolean } = {},
): Promise<Answer> => {
  const { docs } = await payload.find({
    collection: 'users',
    where: { email: { equals: jane.email } },
  })
  const [found] = docs
  const user = isLoggedOut || !found ? undefined : { ...found, collection: 'users' as const }
  const req = await createLocalReq({ user }, payload)
  req.json = () => Promise.resolve(body)
  const { endpoints } = payload.config.globals.find(({ slug }) => slug === 'integrations') ?? {}
  const endpoint = (endpoints || []).find(
    (candidate) => candidate.method === method && candidate.path === '/documentation',
  )
  if (!endpoint) {
    throw new Error(`No ${method} endpoint`)
  }
  const response = await endpoint.handler(req)
  return { body: await response.json(), status: response.status }
}

const list = async (payload: Payload): Promise<DocumentationResponse> =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  (await call(payload, 'get')).body as DocumentationResponse

const read = async (payload: Payload): Promise<DocumentationState> => {
  const state = (await list(payload)).fields[field]
  if (!state) {
    throw new Error(`No state for ${field}`)
  }
  return state
}

const change = async (payload: Payload, body: object): Promise<Answer> => {
  const { version } = await read(payload)
  return call(payload, 'post', { body: { field, version, ...body } })
}

const problem = (message: string) => ({ errors: [{ message }] })

beforeEach(async () => {
  const payload = await start()
  for (const collection of ['users', 'integrations-documentation'] as const) {
    // oxlint-disable-next-line no-await-in-loop
    await payload.delete({ collection, where: { id: { exists: true } } })
  }
  await payload.create({ collection: 'users', data: jane })
})

afterEach(async () => {
  await Promise.all(open.splice(0).map((payload) => payload.destroy()))
})

describe('instructions changed on the site', () => {
  it('a mark shows who and when, and ends when the text is edited or the developer changes it', async () => {
    const payload = await start()
    expect((await read(payload)).report).toBeUndefined()

    expect((await change(payload, { action: 'report' })).status).toBe(200)
    const { report } = await read(payload)
    expect(report?.by).toBe(jane.email)
    expect(Math.abs(Date.now() - Date.parse(report?.at ?? ''))).toBeLessThan(60_000)

    const checkedAgain = await start({
      integrations: declare('1. Open the dashboard.', '2027-01-15'),
    })
    expect((await read(checkedAgain)).report).toBeUndefined()

    await change(payload, { action: 'edit', notes: '1. Open Developers.', url: '' })
    expect((await read(payload)).report).toBeUndefined()

    await change(payload, { action: 'report' })
    expect((await read(payload)).report?.by).toBe(jane.email)
    await change(payload, { action: 'withdraw' })
    expect((await read(payload)).report).toBeUndefined()
  })

  it("an edit replaces the developer's text, also after the developer changes it, until it is restored", async () => {
    const payload = await start()
    await change(payload, {
      action: 'edit',
      notes: '1. Open Developers.\nAsk Maria.',
      url: 'https://docs.example.test/new',
    })
    const updated = await start({ integrations: declare('1. Open Settings.') })
    const edited = await read(updated)
    expect(edited.edit).toMatchObject({
      by: jane.email,
      html: '<ol>\n<li>Open Developers.<br>Ask Maria.</li>\n</ol>\n',
      url: 'https://docs.example.test/new',
    })
    expect(edited.source.notes).toBe('1. Open Developers.\nAsk Maria.')

    await change(updated, { action: 'restore' })
    const restored = await read(updated)
    expect(restored.edit).toBeUndefined()
    expect(restored.source).toEqual({ notes: '1. Open Settings.', url: originalUrl })
  })

  it('refuses a change to a text that has changed since, also when two first changes meet', async () => {
    const payload = await start()
    const { version } = await read(payload)
    const edit = (notes: string) =>
      call(payload, 'post', { body: { action: 'edit', field, notes, version } })

    const answers = await Promise.all([edit('First'), edit('Second')])
    expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([200, 409]))
    const winner = answers[0]?.status === 200 ? 'First' : 'Second'
    expect((await read(payload)).source.notes).toBe(winner)

    const late = await edit('Third')
    expect(late).toEqual({ body: problem(refusedAsOutdated), status: 409 })
    expect((await read(payload)).source.notes).toBe(winner)
  })

  it('follows the read and update access of the page and keeps the stored rows closed', async () => {
    const editor = await start()
    await change(editor, { action: 'edit', notes: 'Edited' })
    const readOnly = await start({ access: { update: () => false } })
    const { edit } = await read(readOnly)
    expect(edit?.html).toBe('<p>Edited</p>\n')
    expect(edit).not.toHaveProperty('by')
    expect((await list(readOnly)).canEdit).toBe(false)
    expect((await change(readOnly, { action: 'report' })).status).toBe(403)
    expect((await read(readOnly)).report).toBeUndefined()

    const payload = await start()
    expect((await list(payload)).canEdit).toBe(true)
    expect((await call(payload, 'get', { isLoggedOut: true })).status).toBe(403)
    const { version } = await read(payload)
    const body = { action: 'edit', field, notes: 'Changed', version }
    expect((await call(payload, 'post', { body, isLoggedOut: true })).status).toBe(403)
    expect((await read(payload)).source.notes).toBe('Edited')

    const { docs } = await payload.find({ collection: 'users' })
    await expect(
      payload.find({
        collection: 'integrations-documentation',
        overrideAccess: false,
        user: docs[0] ? { ...docs[0], collection: 'users' } : null,
      }),
    ).rejects.toThrow('You are not allowed to perform this action.')
  })

  it('refuses an empty text and an incomplete link, and shows HTML in the text as text', async () => {
    const payload = await start()
    expect(await change(payload, { action: 'edit', notes: ' \n', url: '' })).toEqual({
      body: problem('Write the steps or add a link.'),
      status: 400,
    })
    expect(await change(payload, { action: 'edit', notes: 'Steps', url: 'docs.stripe.com' })).toEqual({
      body: problem(
        'The link must be a full web address, such as https://docs.stripe.com/keys. Copy it from the address bar.',
      ),
      status: 400,
    })
    expect((await read(payload)).edit).toBeUndefined()

    await change(payload, {
      action: 'edit',
      notes: '<img src=x onerror=alert(1)> [here](javascript:alert(1))',
    })
    expect((await read(payload)).edit?.html).toBe('<p>&lt;img src=x onerror=alert(1)&gt; here</p>\n')

    // `marked` takes text after an inline <kbd> for finished HTML.
    await change(payload, {
      action: 'edit',
      notes: '<kbd> <svg/onload=alert(1)> ![Menu](https://images.example.test/menu.png)',
    })
    expect((await read(payload)).edit?.html).toBe(
      '<p>&lt;kbd&gt; &lt;svg/onload=alert(1)&gt; <a href="https://images.example.test/menu.png" rel="noopener noreferrer" target="_blank">Menu</a></p>\n',
    )

    expect(await change(payload, { action: 'edit', notes: '>'.repeat(4000) })).toEqual({
      body: problem('The steps cannot be shown. Remove the repeated symbols.'),
      status: 400,
    })
  })

  it('rejects a slug whose documentation collection already exists', () => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const config = {
      collections: [{ slug: 'integrations-documentation', fields: [] }],
      secret: 'unit-test-secret',
    } as unknown as Config
    expect(() => integrationManager({ integrations: declare('Steps') })(config)).toThrow(
      new Error(
        '[@dsfiguer/payload-integration-manager] slug: the plugin stores edited instructions in a collection named "integrations-documentation", which already exists. Choose another slug.',
      ),
    )
  })
})
