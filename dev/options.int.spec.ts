import {
  customCodeBlock,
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

const withDocumentation = (documentation: unknown) => () =>
  apply({ integrations: declare({ stripe: { fields: { secretKey: { documentation } } } }) })

const manage = () => true
const validCustomCode = { access: { manage }, placements: ['head'] }
const customCode = (value: unknown) => () => apply(withValid({ customCode: value }))
const withCustomCode = (extra: object) => customCode({ ...validCustomCode, ...extra })
const block = (value: unknown) => () =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  customCodeBlock(value as Parameters<typeof customCodeBlock>[0])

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
        `${prefix} integrations.stripe.fields.secretKey.requierd: unknown key. Did you mean "required"? Valid keys: label, description, documentation, required, variable.`,
      ],
      [
        'documentation that is not an object',
        withDocumentation('Open the dashboard.'),
        `${prefix} integrations.stripe.fields.secretKey.documentation: expected an object, received string. Pass { url } with the official instructions, { notes, writtenOn } with your own, or all three.`,
      ],
      [
        'empty documentation',
        withDocumentation({}),
        `${prefix} integrations.stripe.fields.secretKey.documentation: has no url or notes. Pass { url } with the official instructions, { notes, writtenOn } with your own, or all three.`,
      ],
      [
        'unknown documentation key',
        withDocumentation({ link: 'https://example.test' }),
        `${prefix} integrations.stripe.fields.secretKey.documentation.link: unknown key. Valid keys: notes, url, writtenOn.`,
      ],
      [
        'documentation url that is not a web address',
        withDocumentation({ url: 'javascript:alert(1)' }),
        `${prefix} integrations.stripe.fields.secretKey.documentation.url: expected a web address, received "javascript:alert(1)". Pass the full address, such as https://docs.stripe.com/keys.`,
      ],
      [
        'documentation url without slashes, which would open a page of the site itself',
        withDocumentation({ url: 'https:docs.stripe.com/keys' }),
        `${prefix} integrations.stripe.fields.secretKey.documentation.url: expected a web address, received "https:docs.stripe.com/keys". Pass the full address, such as https://docs.stripe.com/keys.`,
      ],
      [
        'empty notes',
        withDocumentation({ notes: ' ', writtenOn: '2026-12-23' }),
        `${prefix} integrations.stripe.fields.secretKey.documentation.notes: expected a non-empty string, received string. Pass the notes as Markdown.`,
      ],
      [
        'notes without a date',
        withDocumentation({ notes: 'Open the dashboard.' }),
        `${prefix} integrations.stripe.fields.secretKey.documentation.writtenOn: is required with notes. Pass the day you wrote them, as YYYY-MM-DD.`,
      ],
      [
        'notes with an impossible date',
        withDocumentation({ notes: 'Open the dashboard.', writtenOn: '2026-02-30' }),
        `${prefix} integrations.stripe.fields.secretKey.documentation.writtenOn: expected a date, received "2026-02-30". Pass the day you wrote the notes, as YYYY-MM-DD.`,
      ],
      [
        'date without notes',
        withDocumentation({ url: 'https://example.test', writtenOn: '2026-12-23' }),
        `${prefix} integrations.stripe.fields.secretKey.documentation.writtenOn: is the date of the notes, and there are none. Add notes or leave it out.`,
      ],
      [
        'invalid variable name, without repeating what may be a secret',
        () => apply({ integrations: declare({ stripe: { fields: { secretKey: { variable: 'sk-live-abc123' } } } }) }),
        `${prefix} integrations.stripe.fields.secretKey.variable: invalid name. Pass the variable's name, not its value: letters, digits and underscores, such as STRIPE_SECRET_KEY.`,
      ],
      [
        'variable that is not a string',
        () => apply({ integrations: declare({ stripe: { fields: { secretKey: { variable: 5 } } } }) }),
        `${prefix} integrations.stripe.fields.secretKey.variable: expected a string, received number. Pass the variable's name, not its value: letters, digits and underscores, such as STRIPE_SECRET_KEY.`,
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

  it('each invalid customCode and customCodeBlock option throws its exact error', () => {
    const placementList = 'head, bodyStart, bodyEnd, embed'
    const listPlacements = `List the placements your site renders: ${placementList}.`
    const manageRequired = `${prefix} customCode.access.manage: is required. Pass a Payload access function that says who can add scripts to the site.`

    const cases: [string, () => unknown, string][] = [
      [
        'customCode not an object',
        customCode(true),
        `${prefix} customCode: expected an object, received boolean. Pass { access, placements, slug } or leave it out.`,
      ],
      [
        'unknown customCode key',
        withCustomCode({ placement: ['head'] }),
        `${prefix} customCode.placement: unknown key. Did you mean "placements"? Valid keys: access, placements, slug.`,
      ],
      ['no access', customCode({ placements: ['head'] }), manageRequired],
      ['no manage', withCustomCode({ access: { read: manage } }), manageRequired],
      [
        'access not an object',
        withCustomCode({ access: [] }),
        `${prefix} customCode.access: expected an object, received array. Pass { manage, read }.`,
      ],
      [
        'manage not a function',
        withCustomCode({ access: { manage: true } }),
        `${prefix} customCode.access.manage: expected a function, received boolean. Pass a Payload access function.`,
      ],
      [
        'read not a function',
        withCustomCode({ access: { manage, read: 'admin' } }),
        `${prefix} customCode.access.read: expected a function, received string. Pass a Payload access function.`,
      ],
      [
        'no placements',
        customCode({ access: { manage } }),
        `${prefix} customCode.placements: is required. ${listPlacements}`,
      ],
      [
        'empty placements',
        withCustomCode({ placements: [] }),
        `${prefix} customCode.placements: is required. ${listPlacements}`,
      ],
      [
        'placements not an array',
        withCustomCode({ placements: 'head' }),
        `${prefix} customCode.placements: expected an array, received string. ${listPlacements}`,
      ],
      [
        'unknown placement',
        withCustomCode({ placements: ['head', 'footer'] }),
        `${prefix} customCode.placements: unknown placement "footer". Valid placements: ${placementList}.`,
      ],
      [
        'repeated placement',
        withCustomCode({ placements: ['head', 'embed', 'head'] }),
        `${prefix} customCode.placements: "head" is listed twice. List it once.`,
      ],
      [
        'bad customCode slug',
        withCustomCode({ slug: 'Custom Code' }),
        `${prefix} customCode.slug: invalid. Use lowercase letters, digits and hyphens, starting with a letter.`,
      ],
      [
        'collection slug taken',
        () =>
          apply(withValid({ customCode: { ...validCustomCode, slug: 'snippets' } }), {
            ...baseConfig,
            collections: [{ slug: 'snippets', fields: [] }],
          }),
        `${prefix} customCode.slug: a collection named "snippets" already exists. Choose another slug.`,
      ],
      [
        'block options not an object',
        block(null),
        `${prefix} customCodeBlock: expected an object, received null. Pass { relationTo, slug } or leave it out.`,
      ],
      [
        'unknown block key',
        block({ relationto: 'snippets' }),
        `${prefix} customCodeBlock.relationto: unknown key. Did you mean "relationTo"? Valid keys: relationTo, slug.`,
      ],
      [
        'bad relationTo',
        block({ relationTo: 'Custom Code' }),
        `${prefix} customCodeBlock.relationTo: invalid. Pass the value of customCode.slug.`,
      ],
      [
        'bad block slug',
        block({ slug: 'Custom-Code' }),
        `${prefix} customCodeBlock.slug: invalid. Use letters, digits and hyphens, starting with a lowercase letter.`,
      ],
    ]

    for (const [, run, message] of cases) {
      expect(run).toThrow(new Error(message))
    }
  })
})
