import path from 'node:path'
import { randomUUID } from 'node:crypto'

import { integrationManager } from '@dsfiguer/payload-integration-manager'
import type { IntegrationManagerOptions } from '@dsfiguer/payload-integration-manager'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { buildConfig, BasePayload, type CollectionConfig, type Field, type Payload, type Plugin, type SanitizedConfig } from 'payload'
import sharp from 'sharp'

import { databaseAdapter } from './databaseAdapter.js'
import { temporaryDirectory } from './temporaryDirectory.js'
import { testEmailAdapter } from './testEmailAdapter.js'
import { integrations } from '../integrations.js'

export const defaultSecret = 'test-secret_key'

export type TestPayloadOptions = {
  collections?: CollectionConfig[]
  databaseFile?: string
  plugin?: Plugin
  postgresSchema?: string
  pluginOptions?: Partial<IntegrationManagerOptions>
  secret?: string
  userFields?: Field[]
}

export const newDatabaseFile = (): string => `integration-${randomUUID()}.db`

// Payload pushes the schema once per process for an unchanged schema, so a spec file shares one database file.
const sharedDatabaseFile = newDatabaseFile()

const withDatabaseFile = <Result>(databaseFile: string, build: () => Result): Result => {
  const previous = process.env.DATABASE_URI
  if (previous === undefined || previous === '') {
    process.env.DATABASE_URI = `file:${path.join(temporaryDirectory, databaseFile)}`
  }
  try {
    return build()
  } finally {
    if (previous === undefined) {
      delete process.env.DATABASE_URI
    } else {
      process.env.DATABASE_URI = previous
    }
  }
}

export const buildTestConfig = (options: TestPayloadOptions = {}): Promise<SanitizedConfig> =>
  withDatabaseFile(options.databaseFile ?? sharedDatabaseFile, () =>
    buildConfig({
      collections: [
        { slug: 'users', auth: true, fields: options.userFields ?? [] },
        ...(options.collections ?? []),
      ],
      db: databaseAdapter({ postgresSchema: options.postgresSchema }),
      editor: lexicalEditor(),
      email: testEmailAdapter,
      plugins: [options.plugin ?? integrationManager({ integrations, ...options.pluginOptions })],
      secret: options.secret ?? defaultSecret,
      sharp,
    }),
  )

export const buildTestPayload = async (options: TestPayloadOptions = {}): Promise<Payload> => {
  const config = await buildTestConfig(options)
  // getPayload caches one instance per process and has no `key` option before Payload 3.5x, so build each instance directly.
  return new BasePayload().init({ config })
}
