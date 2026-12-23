import path from 'node:path'

import { mongooseAdapter } from '@payloadcms/db-mongodb'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import type { DatabaseAdapterObj } from 'payload'

import { temporaryDirectory } from './temporaryDirectory.js'

/** `postgresSchema` keeps the tables of a spec with its own collections apart on a shared PostgreSQL database. */
export const databaseAdapter = ({
  postgresSchema,
}: { postgresSchema?: string } = {}): DatabaseAdapterObj => {
  const uri = process.env.DATABASE_URI
  if (uri?.startsWith('mongodb')) {
    return mongooseAdapter({
      // A save in a transaction fails while MongoDB is still creating its collection or indexes.
      afterOpenConnection: async ({ connection }) => {
        await Promise.all(Object.values(connection.models).map((model) => model.init()))
      },
      url: uri,
    })
  }
  if (uri?.startsWith('postgres')) {
    return postgresAdapter({
      pool: { connectionString: uri },
      ...(postgresSchema === undefined ? {} : { schemaName: postgresSchema }),
    })
  }
  const temporaryFile = path.join(temporaryDirectory, 'payload.db')
  return sqliteAdapter({ client: { url: uri || `file:${temporaryFile}` } })
}
