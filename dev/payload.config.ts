import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { customCodeBlock, integrationManager } from '@dsfiguer/payload-integration-manager'
import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { buildConfig } from 'payload'
import sharp from 'sharp'

import { databaseAdapter } from './helpers/databaseAdapter.js'
import { temporaryDirectory } from './helpers/temporaryDirectory.js'
import { testEmailAdapter } from './helpers/testEmailAdapter.js'
import { integrations } from './integrations.js'
import { seed } from './seed.js'

const dirname = path.dirname(fileURLToPath(import.meta.url))

process.env.ROOT_DIR ??= dirname

const mailpitAdapter = () =>
  nodemailerAdapter({
    defaultFromAddress: 'dev@payloadcms.com',
    defaultFromName: 'Payload Dev',
    transportOptions: { host: 'localhost', port: 1125, secure: false },
  })

export default buildConfig({
  admin: {
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [
    {
      slug: 'posts',
      fields: [],
    },
    {
      slug: 'pages',
      access: { read: () => true },
      admin: { useAsTitle: 'title' },
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'slug', type: 'text', index: true, required: true, unique: true },
        { name: 'layout', type: 'blocks', blocks: [customCodeBlock()] },
      ],
    },
    {
      slug: 'media',
      fields: [],
      upload: {
        staticDir: path.join(temporaryDirectory, 'media'),
      },
    },
  ],
  db: databaseAdapter(),
  editor: lexicalEditor(),
  email: process.env.PPW_MAILPIT === '1' ? mailpitAdapter() : testEmailAdapter,
  localization: { defaultLocale: 'en', locales: ['en', 'es'] },
  onInit: async (payload) => {
    await seed(payload)
  },
  plugins: [
    integrationManager({
      customCode: {
        access: { manage: ({ req }) => req.user?.collection === 'users' },
        placements: ['head', 'bodyStart', 'bodyEnd', 'embed'],
      },
      integrations,
    }),
  ],
  secret: process.env.PAYLOAD_SECRET || 'test-secret_key',
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
})
