import type { Payload } from 'payload'

import { PACKAGE_NAME } from './constants.js'
import { decryptSecret, secretLocation } from './crypto.js'
import type { IntegrationsDeclaration, IntegrationValue } from './types.js'

export type ManagerState = {
  cacheSeconds: number
  definitions: IntegrationsDeclaration
  disabled: boolean
  label: string
  slug: string
}

type CacheEntry = { expiresAt: number; values: Record<string, IntegrationValue> }

type InstanceCache = {
  entries: Map<string, CacheEntry>
  generation: number
  lastWriteAt: number
}

/**
 * A global's `afterChange` runs before the transaction commits and Payload has no later hook, so a
 * read that starts right after it can still see the old row. Reads that start inside this window
 * after a write are returned but not cached.
 */
const UNCOMMITTED_WRITE_WINDOW_MS = 2000

const caches = new WeakMap<Payload, InstanceCache>()

const runtimeError = (message: string): Error => new Error(`[${PACKAGE_NAME}] ${message}`)

const cacheFor = (payload: Payload): InstanceCache => {
  const existing = caches.get(payload)
  if (existing) {
    return existing
  }
  const created: InstanceCache = {
    entries: new Map(),
    generation: 0,
    lastWriteAt: Number.NEGATIVE_INFINITY,
  }
  caches.set(payload, created)
  return created
}

export const clearCache = (payload: Payload): void => {
  const cache = cacheFor(payload)
  cache.generation += 1
  cache.lastWriteAt = Date.now()
  cache.entries.clear()
}

export const stateKey: string = PACKAGE_NAME

export const MULTIPLE_REGISTRATION_MESSAGE =
  'integrationManager: registered more than once. Add it to plugins once.'

export const isManagerState = (value: unknown): value is ManagerState =>
  typeof value === 'object' && value !== null && 'definitions' in value && 'slug' in value

const findState = (payload: Payload): ManagerState => {
  const states = payload.config.globals
    .map((global) => global.custom?.[stateKey])
    .filter(isManagerState)
  if (states.length > 1) {
    throw runtimeError(MULTIPLE_REGISTRATION_MESSAGE)
  }
  const [state] = states
  if (!state) {
    throw runtimeError('get: the plugin is not registered. Add integrationManager() to plugins.')
  }
  return state
}

const normalize = (value: unknown, type: string): IntegrationValue => {
  if (type === 'checkbox') {
    return typeof value === 'boolean' ? value : null
  }
  return typeof value === 'string' && value !== '' ? value : null
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export const readIntegration = async (
  payload: Payload,
  definitions: IntegrationsDeclaration,
  slug: string,
): Promise<Record<string, IntegrationValue>> => {
  const state = findState(payload)
  if (state.disabled) {
    throw runtimeError('get: the plugin is disabled.')
  }
  const integration = Object.hasOwn(definitions, slug) ? definitions[slug] : undefined
  if (!integration) {
    throw runtimeError(
      `get: unknown integration "${slug}". Declared: ${Object.keys(definitions).join(', ')}.`,
    )
  }

  const cache = cacheFor(payload)
  const cached = cache.entries.get(slug)
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.values }
  }

  const generation = cache.generation
  const startedAt = Date.now()
  const stored: unknown = await payload.db.findGlobal({ slug: state.slug })
  const section = isRecord(stored) ? stored[slug] : undefined
  const sectionValues = isRecord(section) ? section : {}

  const values: Record<string, IntegrationValue> = {}
  for (const [fieldName, field] of Object.entries(integration.fields)) {
    const storedValue = sectionValues[fieldName]
    const isUnset =
      storedValue === undefined || storedValue === null || (field.type !== 'secret' && storedValue === '')
    const value =
      isUnset && field.type !== 'secret' && field.defaultValue !== undefined
        ? field.defaultValue
        : normalize(storedValue, field.type)
    if (field.type === 'secret' && typeof value === 'string') {
      const result = decryptSecret(
        value,
        payload.secret,
        secretLocation(state.slug, slug, fieldName),
      )
      if (!result.ok) {
        throw runtimeError(
          result.reason === 'key'
            ? `${slug}.${fieldName}: cannot decrypt. PAYLOAD_SECRET has changed since it was saved. Enter the value again on the ${state.label} page.`
            : `${slug}.${fieldName}: cannot decrypt. The stored value was changed or moved, for example by renaming the slug option. Enter the value again on the ${state.label} page.`,
        )
      }
      values[fieldName] = result.plaintext
    } else {
      values[fieldName] = value
    }
  }

  if (
    state.cacheSeconds > 0 &&
    cache.generation === generation &&
    startedAt - cache.lastWriteAt >= UNCOMMITTED_WRITE_WINDOW_MS
  ) {
    cache.entries.set(slug, { expiresAt: Date.now() + state.cacheSeconds * 1000, values })
  }
  return { ...values }
}

export const requireIntegration = async (
  payload: Payload,
  definitions: IntegrationsDeclaration,
  slug: string,
): Promise<Record<string, IntegrationValue>> => {
  const values = await readIntegration(payload, definitions, slug)
  const fields = definitions[slug]?.fields ?? {}
  const missing = Object.entries(fields)
    .filter(([fieldName, field]) => field.required === true && values[fieldName] === null)
    .map(([fieldName]) => fieldName)
  if (missing.length > 0) {
    throw runtimeError(
      `${slug}: missing required ${missing.join(', ')}. Fill them in on the ${findState(payload).label} page.`,
    )
  }
  return values
}

export const getIntegration = (
  payload: Payload,
  slug: string,
): Promise<Record<string, IntegrationValue>> =>
  readIntegration(payload, findState(payload).definitions, slug)
