import type { Access } from 'payload'

import {
  isPlainObject,
  kindOf,
  optionError,
  rejectUnknownKeys,
  resolveAccess,
  slugPattern,
} from '../validation.js'

export const PLACEMENTS = ['head', 'bodyStart', 'bodyEnd', 'embed'] as const

export type CustomCodePlacement = (typeof PLACEMENTS)[number]

export const DEFAULT_CUSTOM_CODE_SLUG = 'custom-code'

export type CustomCodeOptions = {
  access: {
    /**
     * Who can create, edit, reorder, delete and see versions of snippets. These users can run any
     * script on the site. Required.
     */
    manage: Access
    /**
     * Who can see snippets in the admin and pick one in a page. Default: a logged-in user from the
     * admin user collection (`config.admin.user`).
     */
    read?: Access
  }
  /**
   * The placements the site renders. The admin offers only these. Required.
   */
  placements: CustomCodePlacement[]
  /**
   * Slug of the collection that stores the snippets. Lowercase letters, digits and hyphens,
   * starting with a letter. Default: `'custom-code'`.
   */
  slug?: string
}

export type ResolvedCustomCodeOptions = {
  access: { manage: Access; read: Access }
  placements: CustomCodePlacement[]
  slug: string
}

export const isPlacement = (value: unknown): value is CustomCodePlacement =>
  PLACEMENTS.some((placement) => placement === value)

const optionNames = ['access', 'placements', 'slug']
const accessNames = ['manage', 'read'] as const

const resolveCustomCodeAccess = (access: unknown): ResolvedCustomCodeOptions['access'] => {
  const resolved = resolveAccess('customCode.access', access, accessNames, 'Pass { manage, read }.')
  if (!isPlainObject(access) || access.manage === undefined) {
    throw optionError(
      'customCode.access.manage',
      'is required',
      'Pass a Payload access function that says who can add scripts to the site.',
    )
  }
  return resolved
}

const resolvePlacements = (placements: unknown): CustomCodePlacement[] => {
  const valid = PLACEMENTS.join(', ')
  if (placements === undefined || (Array.isArray(placements) && placements.length === 0)) {
    throw optionError(
      'customCode.placements',
      'is required',
      `List the placements your site renders: ${valid}.`,
    )
  }
  if (!Array.isArray(placements)) {
    throw optionError(
      'customCode.placements',
      `expected an array, received ${kindOf(placements)}`,
      `List the placements your site renders: ${valid}.`,
    )
  }
  const resolved: CustomCodePlacement[] = []
  for (const placement of placements as unknown[]) {
    const received = typeof placement === 'string' ? placement : kindOf(placement)
    if (!isPlacement(placement)) {
      throw optionError(
        'customCode.placements',
        `unknown placement "${received}"`,
        `Valid placements: ${valid}.`,
      )
    }
    if (resolved.includes(placement)) {
      throw optionError('customCode.placements', `"${received}" is listed twice`, 'List it once.')
    }
    resolved.push(placement)
  }
  return resolved
}

export const resolveCustomCode = (input: unknown): ResolvedCustomCodeOptions => {
  if (!isPlainObject(input)) {
    throw optionError(
      'customCode',
      `expected an object, received ${kindOf(input)}`,
      `Pass { ${optionNames.join(', ')} } or leave it out.`,
    )
  }
  rejectUnknownKeys('customCode', input, optionNames)
  const { access, placements, slug = DEFAULT_CUSTOM_CODE_SLUG } = input
  const resolvedAccess = resolveCustomCodeAccess(access)
  const resolvedPlacements = resolvePlacements(placements)
  if (typeof slug !== 'string' || !slugPattern.test(slug)) {
    throw optionError(
      'customCode.slug',
      'invalid',
      'Use lowercase letters, digits and hyphens, starting with a letter.',
    )
  }
  return { access: resolvedAccess, placements: resolvedPlacements, slug }
}
