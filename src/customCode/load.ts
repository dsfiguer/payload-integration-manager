import type { CollectionSlug, Payload } from 'payload'
import { cache } from 'react'

import { PACKAGE_NAME } from '../constants.js'
import { stateKey } from '../runtime.js'
import { canBeClosed } from './html.js'
import type { CustomCodePlacement } from './options.js'

export type CustomCodeState = {
  disabled: boolean
  placements: CustomCodePlacement[]
  slug: string
}

export type Snippet = {
  code: string
  id: number | string
  placement: CustomCodePlacement
}

const isCustomCodeState = (value: unknown): value is CustomCodeState =>
  typeof value === 'object' && value !== null && 'placements' in value && 'slug' in value

const findCustomCodeState = (payload: Payload): CustomCodeState | undefined =>
  payload.config.collections
    .map((collection) => collection.custom?.[stateKey])
    .find(isCustomCodeState)

// One query per request, shared by every placement and embed on the page.
const loadEnabledSnippets = cache(async (payload: Payload): Promise<Snippet[]> => {
  const state = findCustomCodeState(payload)
  if (!state) {
    return []
  }
  const { docs } = await payload.find({
    // The generated collection slugs of an app do not include a slug chosen through the options.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-assertion
    collection: state.slug as CollectionSlug,
    depth: 0,
    overrideAccess: true,
    pagination: false,
    sort: '_order',
    where: { enabled: { equals: true } },
  })
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return docs as unknown as Snippet[]
})

export const snippetsFor = async (
  payload: Payload,
  component: 'CustomCode' | 'CustomCodeEmbed',
  placement: CustomCodePlacement,
): Promise<Snippet[]> => {
  const state = findCustomCodeState(payload)
  if (!state) {
    throw new Error(
      `[${PACKAGE_NAME}] ${component}: customCode is not set. Add it to integrationManager().`,
    )
  }
  if (state.disabled) {
    return []
  }
  if (!state.placements.includes(placement)) {
    throw new Error(
      `[${PACKAGE_NAME}] ${component}: placement "${placement}" is not in customCode.placements. Add it.`,
    )
  }
  const snippets = await loadEnabledSnippets(payload)
  // Restoring a version writes to the database without the checks a save makes.
  return snippets.filter((snippet) => snippet.placement === placement && canBeClosed(snippet.code))
}
