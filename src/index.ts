import { APIError, type Config, type Field, type GlobalConfig, type Tab } from 'payload'

import { PACKAGE_NAME, SECRET_FIELD_COMPONENT_PATH, SECRET_MASK } from './constants.js'
import { encryptSecret, secretLocation } from './crypto.js'
import {
  optionError,
  resolveOptions,
  type IntegrationManagerOptions,
  type ResolvedIntegrationManagerOptions,
} from './options.js'
import {
  clearCache,
  isManagerState,
  stateKey,
  type ManagerState,
} from './runtime.js'
import type { FieldDeclaration } from './types.js'

export { defineIntegrations } from './define.js'
export { getIntegration } from './runtime.js'
export type { IntegrationManagerOptions }
export type {
  CheckboxFieldDeclaration,
  FieldDeclaration,
  IntegrationDeclaration,
  Integrations,
  IntegrationsDeclaration,
  IntegrationValues,
  RequiredIntegrationValues,
  SecretFieldDeclaration,
  SelectFieldDeclaration,
  TextFieldDeclaration,
} from './types.js'
export { SECRET_MASK }

const titleCase = (name: string): string =>
  name
    .replaceAll(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')

const secretField = (location: string, name: string, declaration: FieldDeclaration): Field => ({
  name,
  type: 'text',
  admin: {
    components: { Field: SECRET_FIELD_COMPONENT_PATH },
    ...(declaration.description === undefined ? {} : { description: declaration.description }),
  },
  hooks: {
    afterRead: [({ value }) => (typeof value === 'string' && value !== '' ? SECRET_MASK : null)],
    beforeChange: [
      ({ req, siblingDocWithLocales, value }) => {
        const stored: unknown = siblingDocWithLocales?.[name]
        const storedCiphertext = typeof stored === 'string' && stored !== '' ? stored : undefined
        if (value === undefined) {
          return storedCiphertext
        }
        if (value === SECRET_MASK) {
          return storedCiphertext ?? null
        }
        if (value === null || value === '') {
          return null
        }
        if (typeof value !== 'string') {
          throw new APIError(
            `[${PACKAGE_NAME}] ${name}: expected a string or null. Send the new value, null to clear it, or leave it out to keep it.`,
            400,
            undefined,
            true,
          )
        }
        return encryptSecret(value, req.payload.secret, location)
      },
    ],
  },
  label: declaration.label ?? titleCase(name),
  localized: false,
})

const plainField = (name: string, declaration: FieldDeclaration): Field => {
  const label = declaration.label ?? titleCase(name)
  const admin =
    declaration.description === undefined ? undefined : { description: declaration.description }
  switch (declaration.type) {
    case 'checkbox':
      return {
        name,
        type: 'checkbox',
        ...(admin && { admin }),
        ...(declaration.defaultValue !== undefined && { defaultValue: declaration.defaultValue }),
        label,
      }
    case 'select':
      return {
        name,
        type: 'select',
        ...(admin && { admin }),
        ...(declaration.defaultValue !== undefined && { defaultValue: declaration.defaultValue }),
        label,
        options: [...declaration.options],
      }
    default:
      return {
        name,
        type: 'text',
        ...(admin && { admin }),
        ...(declaration.type === 'text' &&
          declaration.defaultValue !== undefined && { defaultValue: declaration.defaultValue }),
        label,
      }
  }
}

const buildTabs = (options: ResolvedIntegrationManagerOptions): Tab[] =>
  Object.entries(options.definitions).map(([slug, integration]) => ({
    name: slug,
    ...(integration.description === undefined ? {} : { description: integration.description }),
    fields: Object.entries(integration.fields).map(([fieldName, field]) =>
      field.type === 'secret'
        ? secretField(secretLocation(options.slug, slug, fieldName), fieldName, field)
        : plainField(fieldName, field),
    ),
    label: integration.label ?? slug,
  }))

const buildGlobal = (options: ResolvedIntegrationManagerOptions): GlobalConfig => {
  const state: ManagerState = {
    cacheSeconds: options.cacheSeconds,
    definitions: options.definitions,
    disabled: options.disabled,
    label: options.label,
    slug: options.slug,
  }
  return {
    slug: options.slug,
    access: options.access,
    admin: { group: options.adminGroup },
    custom: { [stateKey]: state },
    fields: [{ type: 'tabs', tabs: buildTabs(options) }],
    hooks: {
      afterChange: [
        ({ doc, req }) => {
          clearCache(req.payload)
          return doc
        },
      ],
    },
    label: options.label,
  }
}

export const integrationManager =
  (input: IntegrationManagerOptions) =>
  (config: Config): Config => {
    const options = resolveOptions(input)

    if (config.globals?.some((global) => isManagerState(global.custom?.[stateKey]))) {
      throw optionError('integrationManager', 'registered more than once', 'Add it to plugins once.')
    }

    if (config.globals?.some(({ slug }) => slug === options.slug)) {
      throw optionError(
        'slug',
        `a global named "${options.slug}" already exists`,
        'Choose another slug.',
      )
    }

    return {
      ...config,
      admin: {
        ...config.admin,
        dependencies: {
          ...config.admin?.dependencies,
          [SECRET_FIELD_COMPONENT_PATH]: { type: 'component', path: SECRET_FIELD_COMPONENT_PATH },
        },
      },
      globals: [...(config.globals ?? []), buildGlobal(options)],
    }
  }
