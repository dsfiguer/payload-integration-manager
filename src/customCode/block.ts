import { toWords, type Block, type CollectionSlug } from 'payload'

import {
  isPlainObject,
  kindOf,
  optionError,
  rejectUnknownKeys,
  slugPattern,
} from '../validation.js'
import { DEFAULT_CUSTOM_CODE_SLUG } from './options.js'

export type CustomCodeBlockOptions = {
  /** Slug of the snippet collection. Must match `customCode.slug`. Default: `'custom-code'`. */
  relationTo?: string
  /** Slug of the block. Default: `'customCode'`. */
  slug?: string
}

const optionNames = ['relationTo', 'slug']
const blockSlugPattern = /^[a-z][a-zA-Z0-9-]*$/

const validateBlockOptions = (input: unknown): void => {
  if (!isPlainObject(input)) {
    throw optionError(
      'customCodeBlock',
      `expected an object, received ${kindOf(input)}`,
      `Pass { ${optionNames.join(', ')} } or leave it out.`,
    )
  }
  rejectUnknownKeys('customCodeBlock', input, optionNames)
  const { relationTo, slug } = input
  if (
    relationTo !== undefined &&
    (typeof relationTo !== 'string' || !slugPattern.test(relationTo))
  ) {
    throw optionError('customCodeBlock.relationTo', 'invalid', 'Pass the value of customCode.slug.')
  }
  if (slug !== undefined && (typeof slug !== 'string' || !blockSlugPattern.test(slug))) {
    throw optionError(
      'customCodeBlock.slug',
      'invalid',
      'Use letters, digits and hyphens, starting with a lowercase letter.',
    )
  }
}

const buildBlock = ({
  relationTo = DEFAULT_CUSTOM_CODE_SLUG,
  slug = 'customCode',
}: CustomCodeBlockOptions): Block => ({
  slug,
  fields: [
    {
      name: 'snippet',
      type: 'relationship',
      filterOptions: { placement: { equals: 'embed' } },
      // The generated collection slugs of an app do not include a slug chosen through the options.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-assertion
      relationTo: relationTo as CollectionSlug,
      required: true,
    },
  ],
  // Without its own name the block and the `custom-code` collection are both `CustomCode` in GraphQL.
  interfaceName: `${toWords(slug, true)}Block`,
  labels: { plural: 'Custom code', singular: 'Custom code' },
})

/** A block that lets a page editor choose an "Inside a page" snippet. */
export const customCodeBlock = (options: CustomCodeBlockOptions = {}): Block => {
  validateBlockOptions(options)
  return buildBlock(options)
}
