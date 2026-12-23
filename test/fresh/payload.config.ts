import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineIntegrations, integrationManager } from '@dsfiguer/payload-integration-manager'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { buildConfig } from 'payload'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const integrations = defineIntegrations({
  stripe: {
    fields: {
      accountId: {},
      secretKey: { required: true },
    },
    label: 'Stripe',
  },
})

export default buildConfig({
  admin: {
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [{ slug: 'posts', fields: [] }],
  db: sqliteAdapter({
    client: { url: process.env.DATABASE_URI || process.env.DATABASE_URL || 'file:./fresh.db' },
  }),
  plugins: [
    integrationManager({
      customCode: {
        access: {
          manage: ({ req }) => Boolean(req.user),
          read: () => true,
        },
        placements: ['head', 'bodyStart', 'bodyEnd', 'embed'],
      },
      integrations,
    }),
  ],
  secret: process.env.PAYLOAD_SECRET || 'fresh-install-secret',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
})
