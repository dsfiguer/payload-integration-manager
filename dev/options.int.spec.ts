import {
  defineIntegrations,
  integrationManager,
  type IntegrationManagerOptions,
  type IntegrationsDeclaration,
} from '@dsfiguer/payload-integration-manager'
import type { Config } from 'payload'
import { describe, expect, it } from 'vitest'

const prefix = '[@dsfiguer/payload-integration-manager]'
const validDeclaration: IntegrationsDeclaration = { stripe: { fields: { secretKey: {} } } }
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const baseConfig = { collections: [], secret: 'unit-test-secret' } as unknown as Config

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const declare = (definitions: object) => defineIntegrations(definitions as IntegrationsDeclaration)

const apply = (options: object, config: Config = baseConfig): Config =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  integrationManager(options as IntegrationManagerOptions)(config)

const withValid = (extra: object) => ({ integrations: declare(validDeclaration), ...extra })

describe('option validation', () => {
  it('each invalid option throws its exact spec error', () => {
    const longSlug = 'x'.repeat(32)
    const longField = 'y'.repeat(32)
    const first = apply(withValid({ slug: 'first-settings' }))

    const cases: [string, () => unknown, string][] = [
      [
        'unknown option with suggestion',
        () => apply(withValid({ cacheSecond: 5 })),
        `${prefix} cacheSecond: unknown option. Did you mean "cacheSeconds"? Valid options: access, adminGroup, cacheSeconds, customCode, disabled, integrations, label, slug.`,
      ],
      [
        'unknown key in a field',
        () => apply({ integrations: declare({ stripe: { fields: { secretKey: { requierd: true } } } }) }),
        `${prefix} integrations.stripe.fields.secretKey.requierd: unknown key. Did you mean "required"? Valid keys: label, description, required.`,
      ],
      [
        'missing integrations',
        () => apply({}),
        `${prefix} integrations: is required. Pass the result of defineIntegrations().`,
      ],
      [
        'no integrations',
        () => apply({ integrations: declare({}) }),
        `${prefix} integrations: has no integrations. Declare at least one.`,
      ],
      [
        'bad global slug',
        () => apply(withValid({ slug: 'Bad Slug' })),
        `${prefix} slug: invalid. Use lowercase letters, digits and hyphens, starting with a letter.`,
      ],
      [
        'bad integration slug',
        () => apply({ integrations: declare({ 'bad-slug': { fields: { secretKey: {} } } }) }),
        `${prefix} integrations.bad-slug: invalid slug. Use camelCase letters and digits, starting with a letter, at most 32 characters.`,
      ],
      [
        'reserved integration slug',
        () => apply({ integrations: declare({ createdAt: { fields: { secretKey: {} } } }) }),
        `${prefix} integrations.createdAt: "createdAt" is a field Payload adds to every global. Choose another slug. Reserved: id, createdAt, updatedAt, globalType.`,
      ],
      [
        'empty fields',
        () => apply({ integrations: declare({ stripe: { fields: {} } }) }),
        `${prefix} integrations.stripe.fields: has no fields. Declare at least one.`,
      ],
      [
        'invalid field name',
        () => apply({ integrations: declare({ stripe: { fields: { 'secret-key': {} } } }) }),
        `${prefix} integrations.stripe.fields.secret-key: invalid name. Use camelCase letters and digits, starting with a letter, at most 32 characters.`,
      ],
      [
        'database name too long for Postgres',
        () => apply({ integrations: declare({ [longSlug]: { fields: { [longField]: {} } } }) }),
        `${prefix} integrations.${longSlug}.fields.${longField}: database name "${longSlug}_${longField}" is longer than 63 characters. Use a shorter slug or field name.`,
      ],
      [
        'duplicate global slug',
        () => apply(withValid({}), { ...baseConfig, globals: [{ slug: 'integrations', fields: [] }] }),
        `${prefix} slug: a global named "integrations" already exists. Choose another slug.`,
      ],
      [
        'registered twice',
        () => apply(withValid({ slug: 'second-settings' }), first),
        `${prefix} integrationManager: registered more than once. Add it to plugins once.`,
      ],
      [
        'cacheSeconds negative',
        () => apply(withValid({ cacheSeconds: -1 })),
        `${prefix} cacheSeconds: received -1. Pass a whole number of seconds, 0 to turn the cache off.`,
      ],
      [
        'cacheSeconds fraction',
        () => apply(withValid({ cacheSeconds: 1.5 })),
        `${prefix} cacheSeconds: received 1.5. Pass a whole number of seconds, 0 to turn the cache off.`,
      ],
    ]

    for (const [, run, message] of cases) {
      expect(run).toThrow(new Error(message))
    }
  })
})
