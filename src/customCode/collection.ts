import type { CollectionConfig } from 'payload'
import { select as validateSelect } from 'payload/shared'

import { HIDE_LANGUAGE_MENU_COMPONENT_PATH } from '../constants.js'
import { stateKey } from '../runtime.js'
import { canBeClosed, findHeadProblem } from './html.js'
import type { CustomCodeState } from './load.js'
import {
  isPlacement,
  PLACEMENTS,
  type CustomCodePlacement,
  type ResolvedCustomCodeOptions,
} from './options.js'
import { refreshSite } from './refresh.js'

const placementLabels: Record<CustomCodePlacement, string> = {
  bodyEnd: 'End of body',
  bodyStart: 'Start of body',
  embed: 'Inside a page',
  head: 'Head',
}

export const buildCustomCodeCollection = (
  options: ResolvedCustomCodeOptions,
  { adminGroup, disabled }: { adminGroup: string; disabled: boolean },
): CollectionConfig => {
  const { access, placements, slug } = options
  const state: CustomCodeState = { disabled, placements, slug }
  return {
    slug,
    access: {
      create: access.manage,
      delete: access.manage,
      read: access.read,
      readVersions: access.manage,
      update: access.manage,
    },
    admin: {
      components: {
        beforeList: [HIDE_LANGUAGE_MENU_COMPONENT_PATH],
        edit: { beforeDocumentControls: [HIDE_LANGUAGE_MENU_COMPONENT_PATH] },
      },
      defaultColumns: ['name', 'placement', 'enabled'],
      group: adminGroup,
      useAsTitle: 'name',
    },
    custom: { [stateKey]: state },
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'enabled', type: 'checkbox', defaultValue: true },
      {
        name: 'placement',
        type: 'select',
        // Picks the single-value field type, which gives `filterOptions` and `validate` their types.
        hasMany: false,
        // Every placement is declared, so changing `placements` does not change the database enum.
        // The current value stays, so a snippet can be turned off after its placement is removed.
        filterOptions: ({ data, options: declared }) =>
          declared.filter((option) => {
            const value = typeof option === 'string' ? option : option.value
            return isPlacement(value) && (placements.includes(value) || value === data.placement)
          }),
        options: PLACEMENTS.map((value) => ({ label: placementLabels[value], value })),
        required: true,
        validate: (value, args) => {
          const { event, operation, previousValue } = args
          // Pages point at embeds, and a site-wide snippet is not one a page can show.
          if (
            operation === 'update' &&
            isPlacement(value) &&
            isPlacement(previousValue) &&
            (value === 'embed') !== (previousValue === 'embed')
          ) {
            return 'A snippet cannot move to or from "Inside a page". Create a new snippet instead.'
          }
          // The edit form does not always know the stored value, so only a save checks this.
          if (
            event !== 'onChange' &&
            isPlacement(value) &&
            value !== previousValue &&
            !placements.includes(value)
          ) {
            return 'The site does not render this placement.'
          }
          return validateSelect(value, args)
        },
      },
      {
        name: 'code',
        type: 'code',
        admin: {
          description: 'Visitors can see this code. Never paste a secret key here.',
          language: 'html',
        },
        required: true,
        validate: (value, { req, siblingData }) => {
          // Payload's own `code` check lets an empty string and `null` through a required field.
          if (typeof value !== 'string' || value.trim() === '') {
            return req.t('validation:required')
          }
          if (!canBeClosed(value)) {
            return 'This code has a tag that never closes and would hide the rest of the page. Check that you copied all of it.'
          }
          // `siblingData` is the stored document with the request merged in, so this also holds when
          // only `placement` or only `code` is sent.
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion
          const { placement } = siblingData as { placement?: unknown }
          if (placement !== 'head') {
            return true
          }
          return findHeadProblem(value) ?? true
        },
      },
    ],
    ...(disabled ? {} : { hooks: { afterChange: [refreshSite], afterDelete: [refreshSite] } }),
    labels: { plural: 'Custom code', singular: 'Custom code' },
    orderable: true,
    versions: { maxPerDoc: 25 },
  }
}
