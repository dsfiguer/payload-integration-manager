import { getIntegration, integrationManager, SECRET_MASK } from '@dsfiguer/payload-integration-manager'
import { GRAPHQL_POST, REST_GET } from '@payloadcms/next/routes'
import type { Access, Payload } from 'payload'
import { afterEach, describe, expect, it } from 'vitest'

import {
  buildTestPayload,
  defaultSecret,
  type TestPayloadOptions,
} from './helpers/buildTestPayload.js'
import { devUser } from './helpers/credentials.js'
import { integrations } from './integrations.js'

const prefix = '[@dsfiguer/payload-integration-manager]'
const open: Payload[] = []

const clearData = async (payload: Payload): Promise<void> => {
  const empty = Object.fromEntries(
    Object.entries(integrations.definitions).map(([slug, integration]) => [
      slug,
      Object.fromEntries(Object.keys(integration.fields).map((field) => [field, null])),
    ]),
  )
  await payload.updateGlobal({ slug: 'integrations', data: empty })
  // The generated types do not know the test-only `customers` collection.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  for (const collection of ['users', 'customers'] as 'users'[]) {
    await payload.delete({ collection, where: { id: { exists: true } } })
  }
}

const start = async (options?: TestPayloadOptions & { keepData?: boolean }): Promise<Payload> => {
  // Every config here declares the same collections: Payload asks to confirm a schema push that drops a table.
  const payload = await buildTestPayload({
    collections: [{ slug: 'customers', auth: true, fields: [] }],
    ...options,
  })
  open.push(payload)
  if (options?.keepData !== true) {
    await clearData(payload)
  }
  return payload
}

const rawStored = async (payload: Payload): Promise<Record<string, Record<string, unknown>>> => {
  const stored: unknown = await payload.db.findGlobal({ slug: 'integrations' })
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return stored as Record<string, Record<string, unknown>>
}

const save = (payload: Payload, data: Record<string, unknown>) =>
  payload.updateGlobal({ slug: 'integrations', data })

const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds))

afterEach(async () => {
  await Promise.all(open.splice(0).map((payload) => payload.destroy()))
})

describe('storage', () => {
  it('stores a saved value as v1 ciphertext in the database, never plaintext', async () => {
    const payload = await start()
    await save(payload, { stripe: { secretKey: 'sk_live_plaintext_value' } })

    const stored = await rawStored(payload)
    const ciphertext = stored.stripe?.secretKey
    expect(ciphertext).toMatch(/^v1:[0-9a-f]{8}:[\w-]+:[\w-]+:[\w-]+$/)
    expect(JSON.stringify(stored)).not.toContain('sk_live_plaintext_value')
    expect(stored.stripe?.webhookSecret).toBeNull()
  })

  it('REST, GraphQL and Local API reads return the mask or null, never plaintext or ciphertext', async () => {
    const payload = await start()
    await save(payload, { stripe: { secretKey: 'sk_live_plaintext_value' } })
    const ciphertext = String((await rawStored(payload)).stripe?.secretKey)
    await payload.create({ collection: 'users', data: devUser })
    const { token } = await payload.login({ collection: 'users', data: devUser })
    const headers = { Authorization: `JWT ${token}` }

    const local = await payload.findGlobal({ slug: 'integrations' })
    const rest = await (
      await REST_GET(payload.config)(
        new Request('http://localhost/api/globals/integrations', { headers }),
        { params: Promise.resolve({ slug: ['globals', 'integrations'] }) },
      )
    ).text()
    const graphql = await (
      await GRAPHQL_POST(payload.config)(
        new Request('http://localhost/api/graphql', {
          body: JSON.stringify({
            query: '{ Integration { stripe { secretKey webhookSecret } } }',
          }),
          headers: { ...headers, 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
    ).text()

    for (const body of [JSON.stringify(local), rest, graphql]) {
      expect(body).toContain(SECRET_MASK)
      expect(body).not.toContain('sk_live_plaintext_value')
      expect(body).not.toContain(ciphertext)
    }
    expect(local.stripe?.secretKey).toBe(SECRET_MASK)
    expect(local.stripe?.webhookSecret).toBeNull()
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const restBody = JSON.parse(rest) as { stripe: { secretKey: string; webhookSecret: null } }
    expect(restBody.stripe).toMatchObject({ secretKey: SECRET_MASK, webhookSecret: null })
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const graphqlBody = JSON.parse(graphql) as {
      data: { Integration: { stripe: { secretKey: string; webhookSecret: null } } }
    }
    expect(graphqlBody.data.Integration.stripe).toEqual({
      secretKey: SECRET_MASK,
      webhookSecret: null,
    })
  })
})

describe('get and require', () => {
  it('get() returns the decrypted value; a missing key returns null', async () => {
    const payload = await start()
    await save(payload, { stripe: { secretKey: 'sk_one', webhookSecret: 'whsec_two' } })

    expect(await integrations.get(payload, 'stripe')).toEqual({
      accountId: null,
      secretKey: 'sk_one',
      webhookSecret: 'whsec_two',
    })
    expect(await integrations.get(payload, 'mailchimp')).toEqual({
      apiKey: null,
      serverPrefix: null,
    })
  })

  it('saving the mask or leaving a key out keeps the stored value; null or empty string clears it', async () => {
    const payload = await start()
    await save(payload, { stripe: { accountId: 'acct_1', secretKey: 'sk_1', webhookSecret: 'wh_1' } })

    await save(payload, { stripe: { secretKey: SECRET_MASK } })
    expect(await integrations.get(payload, 'stripe')).toEqual({
      accountId: 'acct_1',
      secretKey: 'sk_1',
      webhookSecret: 'wh_1',
    })

    await save(payload, { stripe: { webhookSecret: 'wh_2' } })
    expect(await integrations.get(payload, 'stripe')).toEqual({
      accountId: 'acct_1',
      secretKey: 'sk_1',
      webhookSecret: 'wh_2',
    })

    await save(payload, { stripe: { accountId: null, secretKey: '' } })
    expect(await integrations.get(payload, 'stripe')).toEqual({
      accountId: null,
      secretKey: null,
      webhookSecret: 'wh_2',
    })
    expect((await rawStored(payload)).stripe).toMatchObject({ accountId: null, secretKey: null })
  })

  it('require() throws naming the missing required keys, and returns values when all are set', async () => {
    const payload = await start()
    await expect(integrations.require(payload, 'stripe')).rejects.toThrow(
      `${prefix} stripe: missing required secretKey. Fill them in on the Integrations page.`,
    )

    await save(payload, { stripe: { secretKey: 'sk_ok' } })
    expect(await integrations.require(payload, 'stripe')).toEqual({
      accountId: null,
      secretKey: 'sk_ok',
      webhookSecret: null,
    })
  })

  it('a save clears the cache so the next get() returns the new value', async () => {
    const payload = await start()
    await save(payload, { stripe: { secretKey: 'sk_old' } })
    // Reads within 2 seconds of a save are not cached, so wait before the read that fills the cache.
    await sleep(2200)
    expect((await integrations.get(payload, 'stripe')).secretKey).toBe('sk_old')

    await save(payload, { stripe: { secretKey: 'sk_new' } })
    expect((await integrations.get(payload, 'stripe')).secretKey).toBe('sk_new')
  })

  it('get() rejects an unknown integration slug listing the declared ones', async () => {
    const payload = await start()
    await expect(getIntegration(payload, 'paypal')).rejects.toThrow(
      `${prefix} get: unknown integration "paypal". Declared: stripe, mailchimp.`,
    )
  })
})

describe('moved ciphertext', () => {
  it('a ciphertext copied to another key fails with the "stored value was changed or moved" error', async () => {
    const payload = await start()
    await save(payload, { stripe: { secretKey: 'sk_moved' } })
    const ciphertext = (await rawStored(payload)).stripe?.secretKey
    await payload.db.updateGlobal({
      slug: 'integrations',
      data: { stripe: { webhookSecret: ciphertext } },
    })

    await expect(integrations.get(payload, 'stripe')).rejects.toThrow(
      `${prefix} stripe.webhookSecret: cannot decrypt. The stored value was changed or moved, for example by renaming the slug option. Enter the value again on the Integrations page.`,
    )
  })
})

const editorAccess: Access = ({ req }) => req.user?.email.endsWith('@editors.example.test') === true

describe('README samples', () => {
  it('reads credentials in server code', async () => {
    const payload = await start()
    await save(payload, { stripe: { secretKey: 'sk_sample' }, mailchimp: { apiKey: 'mc_sample' } })
    class StripeClient {
      constructor(readonly secretKey: string) {}
    }

    const stripe = await integrations.require(payload, 'stripe')
    const client = new StripeClient(stripe.secretKey)

    const mailchimp = await integrations.get(payload, 'mailchimp')
    if (mailchimp.apiKey === null) {
      throw new Error('Mailchimp is not set up yet.')
    }
    const newsletterKey = mailchimp.apiKey

    expect(client.secretKey).toBe('sk_sample')
    expect(newsletterKey).toBe('mc_sample')
  })

  it('custom access lets editors save', async () => {
    const payload = await start({
      plugin: integrationManager({
        integrations,
        access: { read: editorAccess, update: editorAccess },
      }),
    })
    const admin = await payload.create({ collection: 'users', data: devUser })
    const editor = await payload.create({
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      collection: 'customers' as 'users',
      data: { email: 'ana@editors.example.test', password: 'test' },
    })
    const update = (user: object) =>
      payload.updateGlobal({
        data: { stripe: { secretKey: 'sk_editor' } },
        overrideAccess: false,
        slug: 'integrations',
        user,
      })

    await expect(update({ ...editor, collection: 'customers' })).resolves.toMatchObject({
      stripe: { secretKey: SECRET_MASK },
    })
    await expect(update({ ...admin, collection: 'users' })).rejects.toThrow(
      'You are not allowed to perform this action.',
    )
  })
})

describe('PAYLOAD_SECRET', () => {
  it('a value saved under one PAYLOAD_SECRET fails with the "PAYLOAD_SECRET has changed" error under another', async () => {
    const first = await start({ secret: defaultSecret })
    await save(first, { stripe: { secretKey: 'sk_secret' } })
    expect((await integrations.get(first, 'stripe')).secretKey).toBe('sk_secret')
    await first.destroy()
    open.splice(open.indexOf(first), 1)

    const second = await start({ keepData: true, secret: 'a-different-payload-secret' })
    await expect(integrations.get(second, 'stripe')).rejects.toThrow(
      `${prefix} stripe.secretKey: cannot decrypt. PAYLOAD_SECRET has changed since it was saved. Enter the value again on the Integrations page.`,
    )
  })
})

describe('default access', () => {
  it('refuses users from a non-admin auth collection and anonymous requests; allows admin users', async () => {
    const payload = await start()
    const admin = await payload.create({ collection: 'users', data: devUser })
    const customer = await payload.create({
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      collection: 'customers' as 'users',
      data: { email: 'customer@example.test', password: 'test' },
    })
    await save(payload, { stripe: { secretKey: 'sk_guarded' } })

    const asAdmin = { ...admin, collection: 'users' as const }
    const asCustomer = { ...customer, collection: 'customers' as const }

    await expect(
      payload.findGlobal({ slug: 'integrations', overrideAccess: false, user: asAdmin }),
    ).resolves.toMatchObject({ stripe: { secretKey: SECRET_MASK } })
    await expect(
      payload.updateGlobal({
        data: { stripe: { accountId: 'acct_admin' } },
        overrideAccess: false,
        slug: 'integrations',
        user: asAdmin,
      }),
    ).resolves.toMatchObject({ stripe: { accountId: SECRET_MASK } })

    for (const user of [asCustomer, undefined]) {
      await expect(
        payload.findGlobal({ slug: 'integrations', overrideAccess: false, user }),
      ).rejects.toThrow('You are not allowed to perform this action.')
      await expect(
        payload.updateGlobal({
          data: { stripe: { accountId: 'acct_other' } },
          overrideAccess: false,
          slug: 'integrations',
          user,
        }),
      ).rejects.toThrow('You are not allowed to perform this action.')
    }
  })
})

describe('disabled', () => {
  it('disabled: true keeps the global and encrypts on save, but get() throws "the plugin is disabled"', async () => {
    const payload = await start({ pluginOptions: { disabled: true } })
    await save(payload, { stripe: { secretKey: 'sk_disabled_plaintext' } })

    const stored = await rawStored(payload)
    expect(String(stored.stripe?.secretKey)).toMatch(/^v1:/)
    expect(JSON.stringify(stored)).not.toContain('sk_disabled_plaintext')
    expect((await payload.findGlobal({ slug: 'integrations' })).stripe?.secretKey).toBe(SECRET_MASK)

    await expect(integrations.get(payload, 'stripe')).rejects.toThrow(
      `${prefix} get: the plugin is disabled.`,
    )
    await expect(integrations.require(payload, 'stripe')).rejects.toThrow(
      `${prefix} get: the plugin is disabled.`,
    )
  })
})

