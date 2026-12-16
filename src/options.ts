import type { Access } from 'payload'

import { PACKAGE_NAME } from './constants.js'
import {
  INTEGRATIONS_BRAND,
  type IntegrationsDeclaration,
  type IntegrationsHandle,
} from './types.js'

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
   * Turns the plugin's behaviour off: `get` and `require` throw. The global, its fields, hooks and
   * admin components stay registered, so secrets are still encrypted on save and the database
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
  definitions: IntegrationsDeclaration
  disabled: boolean
  label: string
  slug: string
}

export const optionError = (option: string, problem: string, fix: string): Error =>
  new Error(`[${PACKAGE_NAME}] ${option}: ${problem}.${fix === '' ? '' : ` ${fix}`}`)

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
  'disabled',
  'integrations',
  'label',
  'slug',
]

const MAX_NAME_LENGTH = 32
const MAX_DATABASE_NAME_LENGTH = 63
const camelCaseName = /^[a-z][a-zA-Z0-9]*$/
const globalSlugPattern = /^[a-z][a-z0-9-]*$/
const fieldTypes = ['secret', 'text', 'select', 'checkbox']
const commonFieldKeys = ['type', 'label', 'description', 'required']
const fieldKeysByType: Record<string, readonly string[]> = {
  checkbox: [...commonFieldKeys, 'defaultValue'],
  secret: commonFieldKeys,
  select: [...commonFieldKeys, 'defaultValue', 'options'],
  text: [...commonFieldKeys, 'defaultValue'],
}
const integrationKeys = ['label', 'description', 'fields']
const accessNames = ['read', 'update'] as const
const payloadGlobalFieldNames = ['id', 'createdAt', 'updatedAt', 'globalType']

const editDistance = (from: string, to: string): number => {
  let previous = Array.from({ length: to.length + 1 }, (_, index) => index)
  for (let row = 1; row <= from.length; row++) {
    const current = [row]
    for (let column = 1; column <= to.length; column++) {
      const substitution = (previous[column - 1] ?? 0) + (from[row - 1] === to[column - 1] ? 0 : 1)
      current.push(
        Math.min((previous[column] ?? 0) + 1, (current[column - 1] ?? 0) + 1, substitution),
      )
    }
    previous = current
  }
  return previous[to.length] ?? 0
}

const rejectUnknownKeys = (path: string, input: object, validNames: readonly string[]): void => {
  for (const name of Object.keys(input)) {
    if (!validNames.includes(name)) {
      const closest = validNames.find((validName) => editDistance(name, validName) <= 2)
      const valid = `Valid ${path === '' ? 'options' : 'keys'}: ${validNames.join(', ')}.`
      throw optionError(
        path === '' ? name : `${path}.${name}`,
        path === '' ? 'unknown option' : 'unknown key',
        closest ? `Did you mean "${closest}"? ${valid}` : valid,
      )
    }
  }
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const kindOf = (value: unknown): string => {
  if (value === null) {
    return 'null'
  }
  if (Array.isArray(value)) {
    return 'array'
  }
  return typeof value
}

const describeReceived = (value: unknown): string =>
  typeof value === 'string' ? JSON.stringify(value) : typeof value === 'number' ? String(value) : kindOf(value)

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== ''

const invalidName = (path: string, what: 'name' | 'slug'): Error =>
  optionError(
    path,
    `invalid ${what}`,
    'Use camelCase letters and digits, starting with a letter, at most 32 characters.',
  )

const validateField = (path: string, field: unknown): void => {
  if (!isPlainObject(field)) {
    throw optionError(path, `expected an object, received ${kindOf(field)}`, 'Pass { type, ... }.')
  }
  const { defaultValue, description, label, options, required, type } = field
  if (typeof type !== 'string' || !fieldTypes.includes(type)) {
    throw optionError(
      `${path}.type`,
      `"${String(type)}" is not supported`,
      'Use secret, text, select or checkbox.',
    )
  }
  if (type === 'secret' && 'defaultValue' in field) {
    throw optionError(`${path}.defaultValue`, 'not allowed on a secret', 'Remove it.')
  }
  rejectUnknownKeys(path, field, fieldKeysByType[type] ?? commonFieldKeys)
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
  if (required !== undefined && typeof required !== 'boolean') {
    throw optionError(
      `${path}.required`,
      `expected a boolean, received ${kindOf(required)}`,
      'Pass true or false.',
    )
  }

  if (type === 'select') {
    if (!Array.isArray(options) || options.length === 0) {
      throw optionError(`${path}.options`, 'is empty', 'Give at least one option.')
    }
    const seen = new Set<string>()
    for (const option of options as unknown[]) {
      if (!isNonEmptyString(option)) {
        throw optionError(
          `${path}.options`,
          `"${String(option)}" is not a non-empty string`,
          'Use strings.',
        )
      }
      if (seen.has(option)) {
        throw optionError(`${path}.options`, `"${option}" is listed twice`, 'Remove the duplicate.')
      }
      seen.add(option)
    }
    if (
      defaultValue !== undefined &&
      (typeof defaultValue !== 'string' || !seen.has(defaultValue))
    ) {
      throw optionError(
        `${path}.defaultValue`,
        `"${typeof defaultValue === 'string' ? defaultValue : kindOf(defaultValue)}" is not in options`,
        'Use one of the options.',
      )
    }
  } else if (
    defaultValue !== undefined &&
    typeof defaultValue !== (type === 'text' ? 'string' : 'boolean')
  ) {
    throw optionError(
      `${path}.defaultValue`,
      `expected a ${type === 'text' ? 'string' : 'boolean'}, received ${kindOf(defaultValue)}`,
      `Pass a ${type === 'text' ? 'string' : 'boolean'}.`,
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
    .replaceAll(/(.)([A-Z]+)/g, (_match, previous: string, capitals: string) =>
      `${previous}_${capitals.toLowerCase().split('').join('_')}`,
    )
    .toLowerCase()
}

const validateDatabaseNames = (definitions: IntegrationsDeclaration, globalSlug: string): void => {
  for (const [slug, integration] of Object.entries(definitions)) {
    for (const [fieldName, field] of Object.entries(integration.fields)) {
      const columnName = `${toSnakeCase(slug)}_${toSnakeCase(fieldName)}`
      const enumName = `enum_${toSnakeCase(globalSlug)}_${columnName}`
      const tooLong = [columnName, ...(field.type === 'select' ? [enumName] : [])].find(
        (name) => name.length > MAX_DATABASE_NAME_LENGTH,
      )
      if (tooLong !== undefined) {
        throw optionError(
          `integrations.${slug}.fields.${fieldName}`,
          `database name "${tooLong}" is longer than ${MAX_DATABASE_NAME_LENGTH} characters`,
          'Use a shorter slug or field name.',
        )
      }
    }
  }
}

const requireAdminUser: Access = ({ req }) =>
  req.user !== null && req.user !== undefined && req.user.collection === req.payload.config.admin.user

const resolveAccess = (
  access: IntegrationManagerOptions['access'],
): ResolvedIntegrationManagerOptions['access'] => {
  if (access !== undefined && !isPlainObject(access)) {
    throw optionError(
      'access',
      `expected an object, received ${kindOf(access)}`,
      'Pass { read, update } or leave it out.',
    )
  }
  if (access !== undefined) {
    rejectUnknownKeys('access', access, accessNames)
  }
  const resolved = { read: requireAdminUser, update: requireAdminUser }
  for (const name of accessNames) {
    const candidate = access?.[name]
    if (candidate === undefined) {
      continue
    }
    if (typeof candidate !== 'function') {
      throw optionError(
        `access.${name}`,
        `expected a function, received ${kindOf(candidate)}`,
        'Pass a Payload access function.',
      )
    }
    resolved[name] = candidate
  }
  return resolved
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
    disabled = defaults.disabled,
    integrations,
    label = defaults.label,
    slug = defaults.slug,
  } = input ?? {}

  const definitions = validateIntegrations(integrations)

  if (typeof slug !== 'string' || !globalSlugPattern.test(slug)) {
    throw optionError(
      'slug',
      'invalid',
      'Use lowercase letters, digits and hyphens, starting with a letter.',
    )
  }
  const resolvedLabel = resolveText('label', label)
  const resolvedAdminGroup = resolveText('adminGroup', adminGroup)
  const resolvedAccess = resolveAccess(access)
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
  validateDatabaseNames(definitions, slug)

  return {
    access: resolvedAccess,
    adminGroup: resolvedAdminGroup,
    cacheSeconds,
    definitions,
    disabled,
    label: resolvedLabel,
    slug,
  }
}
