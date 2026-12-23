import { expect, type APIRequestContext, type APIResponse } from '@playwright/test'

import { devUser } from './credentials.js'

export type Doc = {
  _order?: string
  id: number | string
  layout?: object[]
  title?: string
}

export type SiteApi = {
  create: (collection: string, data: object) => Promise<Doc>
  findOne: (collection: string, field: string, value: string) => Promise<Doc>
  moveBefore: (collection: string, id: number | string, target: Doc) => Promise<void>
  remove: (collection: string, id: number | string) => Promise<void>
  update: (collection: string, id: number | string, data: object) => Promise<void>
}

const body = async <Body>(response: APIResponse): Promise<Body> => {
  expect(response.ok(), `${response.url()}: ${await response.text()}`).toBe(true)
  // The test says which shape the endpoint answers with.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return (await response.json()) as Body
}

/** The REST API of the dev app, logged in as the dev user. */
export const siteApi = async (request: APIRequestContext): Promise<SiteApi> => {
  const { token } = await body<{ token: string }>(
    await request.post('/api/users/login', { data: devUser }),
  )
  const headers = { Authorization: `JWT ${token}` }
  return {
    create: async (collection, data) =>
      (await body<{ doc: Doc }>(await request.post(`/api/${collection}`, { data, headers }))).doc,
    findOne: async (collection, field, value) => {
      const { docs } = await body<{ docs: Doc[] }>(
        await request.get(`/api/${collection}`, {
          headers,
          params: { depth: '0', [`where[${field}][equals]`]: value },
        }),
      )
      const [doc] = docs
      if (!doc) {
        throw new Error(`No ${collection} with ${field} "${value}".`)
      }
      return doc
    },
    moveBefore: async (collection, id, target) => {
      await body(
        await request.post('/api/reorder', {
          data: {
            collectionSlug: collection,
            docsToMove: [id],
            newKeyWillBe: 'less',
            orderableFieldName: '_order',
            target: { id: target.id, key: target._order },
          },
          headers,
        }),
      )
    },
    remove: async (collection, id) => {
      await body(await request.delete(`/api/${collection}/${id}`, { headers }))
    },
    update: async (collection, id, data) => {
      await body(await request.patch(`/api/${collection}/${id}`, { data, headers }))
    },
  }
}
