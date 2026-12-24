import type { Access } from 'payload'

import {
  resolveCustomCode,
  type CustomCodeOptions,
  type ResolvedCustomCodeOptions,
} from './customCode/options.js'
import {
  INTEGRATIONS_BRAND,
  type IntegrationsDeclaration,
  type IntegrationsHandle,
} from './types.js'
import {
  isPlainObject,
  kindOf,
  optionError,
  rejectUnknownKeys,
  resolveAccess,
  slugPattern,
} from './validation.js'

export { optionError }

export type IntegrationManagerOptions = {
  /**
   * Who can open and save the page. Each defaults to a logged-in user from the admin user collection (`config.admin.user`).
   */
  access?: { read?: Access; update?: Access }
  /**
   * Admin navigation group of the settings page. Default: `'Settings'`.
   */
  adminGroup?: string
  /**
   * Seconds `get` keeps decrypted values in memory. A save on this server clears them at once.
   * `0` turns the cache off. Default: `30`.
   */
  cacheSeconds?: number
  /**
   * Adds the Custom code page, where trusted users paste third-party code that the site renders.
   * Default: not set, the feature is off.
   */
  customCode?: CustomCodeOptions
  /**
   * Turns the plugin's behaviour off: `get` and `require` throw, and custom code is not rendered. The global, its fields, hooks and
   * admin components stay registered, so values are still encrypted on save and the database
   * schema and the import map do not change. Default: `false`.
   */
  disabled?: boolean
  /**
   * The integrations and their fields: the result of `defineIntegrations()`. Required.
   */
  integrations: IntegrationsHandle
  /**
   * Page title and navigation label. Default: `'Integrations'`.
   */
  label?: string
  /**
   * Slug of the global that stores the values. Lowercase letters, digits and hyphens, starting
   * with a letter. Default: `'integrations'`.
   */
  slug?: string
}

export type ResolvedIntegrationManagerOptions = {
  access: { read: Access; update: Access }
  adminGroup: string
  cacheSeconds: number
  customCode: ResolvedCustomCodeOptions | undefined
  definitions: IntegrationsDeclaration
  disabled: boolean
  label: string
  slug: string
}

const defaults = {
  adminGroup: 'Settings',
  cacheSeconds: 30,
  disabled: false,
  label: 'Integrations',
  slug: 'integrations',
}

const optionNames = [
  'access',
  'adminGroup',
  'cacheSeconds',
  'customCode',
  'disabled',
  'integrations',
  'label',
  'slug',
]

const MAX_NAME_LENGTH = 32
const MAX_DATABASE_NAME_LENGTH = 63
const camelCaseName = /^[a-z][a-zA-Z0-9]*$/
const variableName = /^[A-Za-z_][A-Za-z0-9_]*$/
const fieldKeys = ['label', 'description', 'documentation', 'required', 'variable']
const documentationKeys = ['notes', 'url', 'writtenOn']
const integrationKeys = ['label', 'description', 'fields']
const accessNames = ['read', 'update'] as const
const payloadGlobalFieldNames = ['id', 'createdAt', 'updatedAt', 'globalType']

const describeReceived = (value: unknown): string =>
  typeof value === 'string'
    ? JSON.stringify(value)
    : typeof value === 'number'
      ? String(value)
      : kindOf(value)

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== ''

const invalidName = (path: string, what: 'name' | 'slug'): Error =>
  optionError(
    path,
    `invalid ${what}`,
    'Use camelCase letters and digits, starting with a letter, at most 32 characters.',
  )

const isWebAddress = (value: unknown): value is string =>
  // `URL` accepts `https:docs.stripe.com`, which a browser reads as a page of the site itself.
  typeof value === 'string' && /^https?:\/\//i.test(value) && URL.canParse(value)

const isCalendarDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
  const date = new Date(`${value}T00:00:00Z`)
  // JavaScript turns February 30 into March 2.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

const validateDocumentation = (path: string, documentation: unknown): void => {
  if (!isPlainObject(documentation)) {
    throw optionError(
      path,
      `expected an object, received ${kindOf(documentation)}`,
      'Pass { url } with the official instructions, { notes, writtenOn } with your own, or all three.',
    )
  }
  rejectUnknownKeys(path, documentation, documentationKeys)
  const { notes, url, writtenOn } = documentation
  if (url === undefined && notes === undefined) {
    throw optionError(
      path,
      'has no url or notes',
      'Pass { url } with the official instructions, { notes, writtenOn } with your own, or all three.',
    )
  }
  if (url !== undefined && !isWebAddress(url)) {
    throw optionError(
      `${path}.url`,
      `expected a web address, received ${describeReceived(url)}`,
      'Pass the full address, such as https://docs.stripe.com/keys.',
    )
  }
  if (notes !== undefined && !isNonEmptyString(notes)) {
    throw optionError(
      `${path}.notes`,
      `expected a non-empty string, received ${kindOf(notes)}`,
      'Pass the notes as Markdown.',
    )
  }
  if (notes === undefined && writtenOn !== undefined) {
    throw optionError(
      `${path}.writtenOn`,
      'is the date of the notes, and there are none',
      'Add notes or leave it out.',
    )
  }
  if (notes !== undefined && writtenOn === undefined) {
    throw optionError(
      `${path}.writtenOn`,
      'is required with notes',
      'Pass the day you wrote them, as YYYY-MM-DD.',
    )
  }
  if (writtenOn !== undefined && !isCalendarDate(writtenOn)) {
    throw optionError(
      `${path}.writtenOn`,
      `expected a date, received ${describeReceived(writtenOn)}`,
      'Pass the day you wrote the notes, as YYYY-MM-DD.',
    )
  }
}

const validateField = (path: string, field: unknown): void => {
  if (!isPlainObject(field)) {
    throw optionError(
      path,
      `expected an object, received ${kindOf(field)}`,
      'Pass { label?, description?, documentation?, required?, variable? }.',
    )
  }
  rejectUnknownKeys(path, field, fieldKeys)
  const { description, documentation, label, required, variable } = field
  if (label !== undefined && !isNonEmptyString(label)) {
    throw optionError(
      `${path}.label`,
      `expected a non-empty string, received ${kindOf(label)}`,
      'Pass the label text.',
    )
  }
  if (description !== undefined && typeof description !== 'string') {
    throw optionError(
      `${path}.description`,
      `expected a string, received ${kindOf(description)}`,
      'Pass the help text.',
    )
  }
  if (documentation !== undefined) {
    validateDocumentation(`${path}.documentation`, documentation)
  }
  if (required !== undefined && typeof required !== 'boolean') {
    throw optionError(
      `${path}.required`,
      `expected a boolean, received ${kindOf(required)}`,
      'Pass true or false.',
    )
  }
  if (variable !== undefined && (typeof variable !== 'string' || !variableName.test(variable))) {
    throw optionError(
      `${path}.variable`,
      // A string is not repeated, because it may be the secret itself.
      typeof variable === 'string'
        ? 'invalid name'
        : `expected a string, received ${kindOf(variable)}`,
      "Pass the variable's name, not its value: letters, digits and underscores, such as STRIPE_SECRET_KEY.",
    )
  }
}

const isIntegrationsHandle = (value: unknown): value is IntegrationsHandle =>
  isPlainObject(value) && value.brand === INTEGRATIONS_BRAND && isPlainObject(value.definitions)

const validateIntegrations = (integrations: unknown): IntegrationsDeclaration => {
  if (!isIntegrationsHandle(integrations)) {
    throw optionError('integrations', 'is required', 'Pass the result of defineIntegrations().')
  }
  const { definitions } = integrations
  const slugs = Object.keys(definitions)
  if (slugs.length === 0) {
    throw optionError('integrations', 'has no integrations', 'Declare at least one.')
  }
  for (const slug of slugs) {
    const path = `integrations.${slug}`
    const integration: unknown = definitions[slug]
    if (slug.length > MAX_NAME_LENGTH || !camelCaseName.test(slug)) {
      throw invalidName(path, 'slug')
    }
    if (payloadGlobalFieldNames.includes(slug)) {
      throw optionError(
        path,
        `"${slug}" is a field Payload adds to every global`,
        `Choose another slug. Reserved: ${payloadGlobalFieldNames.join(', ')}.`,
      )
    }
    if (!isPlainObject(integration)) {
      throw optionError(
        path,
        `expected an object, received ${kindOf(integration)}`,
        'Pass { fields, label?, description? }.',
      )
    }
    rejectUnknownKeys(path, integration, integrationKeys)
    if (integration.label !== undefined && !isNonEmptyString(integration.label)) {
      throw optionError(
        `${path}.label`,
        `expected a non-empty string, received ${kindOf(integration.label)}`,
        'Pass the label text.',
      )
    }
    if (integration.description !== undefined && typeof integration.description !== 'string') {
      throw optionError(
        `${path}.description`,
        `expected a string, received ${kindOf(integration.description)}`,
        'Pass the help text.',
      )
    }
    const fields = integration.fields
    if (!isPlainObject(fields) || Object.keys(fields).length === 0) {
      throw optionError(`${path}.fields`, 'has no fields', 'Declare at least one.')
    }
    for (const [fieldName, field] of Object.entries(fields)) {
      const fieldPath = `${path}.fields.${fieldName}`
      if (fieldName.length > MAX_NAME_LENGTH || !camelCaseName.test(fieldName)) {
        throw invalidName(fieldPath, 'name')
      }
      validateField(fieldPath, field)
    }
  }
  return definitions
}

/** Same rule as the `to-snake-case` package that `@payloadcms/drizzle` uses: every capital letter starts a new word, so `apiKEY` becomes `api_k_e_y`. */
const toSnakeCase = (value: string): string => {
  if (/[-_]/.test(value)) {
    return value
      .replaceAll(/[\W_]+(.|$)/g, (_match, next: string) => (next ? ` ${next}` : ''))
      .toLowerCase()
      .replaceAll(/\s/g, '_')
  }
  if (!/[a-z][A-Z]|[A-Z][a-z]/.test(value)) {
    return value.toLowerCase()
  }
  return value
    .replaceAll(
      /(.)([A-Z]+)/g,
      (_match, previous: string, capitals: string) =>
        `${previous}_${capitals.toLowerCase().split('').join('_')}`,
    )
    .toLowerCase()
}

const validateDatabaseNames = (definitions: IntegrationsDeclaration): void => {
  for (const [slug, integration] of Object.entries(definitions)) {
    for (const fieldName of Object.keys(integration.fields)) {
      const columnName = `${toSnakeCase(slug)}_${toSnakeCase(fieldName)}`
      if (columnName.length > MAX_DATABASE_NAME_LENGTH) {
        throw optionError(
          `integrations.${slug}.fields.${fieldName}`,
          `database name "${columnName}" is longer than ${MAX_DATABASE_NAME_LENGTH} characters`,
          'Use a shorter slug or field name.',
        )
      }
    }
  }
}

const resolveText = (name: 'adminGroup' | 'label', value: unknown): string => {
  if (!isNonEmptyString(value)) {
    throw optionError(
      name,
      `expected a non-empty string, received ${kindOf(value)}`,
      'Pass the text to show.',
    )
  }
  return value
}

export const resolveOptions = (
  input: IntegrationManagerOptions | undefined,
): ResolvedIntegrationManagerOptions => {
  if (input !== undefined && !isPlainObject(input)) {
    throw optionError(
      'options',
      `expected an object, received ${kindOf(input)}`,
      `Pass { ${optionNames.join(', ')} }.`,
    )
  }
  rejectUnknownKeys('', input ?? {}, optionNames)
  const {
    access,
    adminGroup = defaults.adminGroup,
    cacheSeconds = defaults.cacheSeconds,
    customCode,
    disabled = defaults.disabled,
    integrations,
    label = defaults.label,
    slug = defaults.slug,
  } = input ?? {}

  const definitions = validateIntegrations(integrations)

  if (typeof slug !== 'string' || !slugPattern.test(slug)) {
    throw optionError(
      'slug',
      'invalid',
      'Use lowercase letters, digits and hyphens, starting with a letter.',
    )
  }
  const resolvedLabel = resolveText('label', label)
  const resolvedAdminGroup = resolveText('adminGroup', adminGroup)
  const resolvedAccess = resolveAccess(
    'access',
    access,
    accessNames,
    'Pass { read, update } or leave it out.',
  )
  if (typeof cacheSeconds !== 'number' || !Number.isInteger(cacheSeconds) || cacheSeconds < 0) {
    throw optionError(
      'cacheSeconds',
      `received ${describeReceived(cacheSeconds)}`,
      'Pass a whole number of seconds, 0 to turn the cache off.',
    )
  }
  if (typeof disabled !== 'boolean') {
    throw optionError(
      'disabled',
      `expected a boolean, received ${kindOf(disabled)}`,
      'Pass true or false.',
    )
  }
  const resolvedCustomCode = customCode === undefined ? undefined : resolveCustomCode(customCode)
  validateDatabaseNames(definitions)

  return {
    access: resolvedAccess,
    adminGroup: resolvedAdminGroup,
    cacheSeconds,
    customCode: resolvedCustomCode,
    definitions,
    disabled,
    label: resolvedLabel,
    slug,
  }
}
