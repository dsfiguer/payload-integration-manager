import type { Payload } from 'payload'

import { devUser } from './helpers/credentials.js'

// Each snippet records that it ran, so the site pages show what ran and in which order.
const logScript = (name: string): string =>
  `<script>(window.customCodeLog = window.customCodeLog || []).push('${name}')</script>`

const snippets = [
  { name: 'Head snippet', code: logScript('head'), placement: 'head' },
  { name: 'Start of body snippet', code: logScript('bodyStart'), placement: 'bodyStart' },
  { name: 'End of body snippet', code: logScript('bodyEnd'), placement: 'bodyEnd' },
  {
    name: 'Page snippet',
    code: `<p>Embedded snippet</p>\n${logScript('embed')}`,
    placement: 'embed',
  },
] as const

const pages = [
  { slug: 'home', title: 'Home' },
  { slug: 'about', title: 'About' },
]

const seedCustomCode = async (payload: Payload) => {
  const { totalDocs } = await payload.count({ collection: 'custom-code' })
  if (totalDocs) {
    return
  }
  for (const data of snippets) {
    // One at a time: the list order is the order of creation.
    // oxlint-disable-next-line no-await-in-loop
    await payload.create({ collection: 'custom-code', data })
  }
}

const seedPages = async (payload: Payload) => {
  const { totalDocs } = await payload.count({ collection: 'pages' })
  if (totalDocs) {
    return
  }
  const embeds = await payload.find({
    collection: 'custom-code',
    limit: 1,
    where: { placement: { equals: 'embed' } },
  })
  const snippet = embeds.docs[0]?.id
  for (const page of pages) {
    // oxlint-disable-next-line no-await-in-loop
    await payload.create({
      collection: 'pages',
      data: {
        ...page,
        layout: snippet === undefined ? [] : [{ blockType: 'customCode', snippet }],
      },
    })
  }
}

export const seed = async (payload: Payload) => {
  const { totalDocs } = await payload.count({
    collection: 'users',
    where: {
      email: {
        equals: devUser.email,
      },
    },
  })

  if (!totalDocs) {
    await payload.create({
      collection: 'users',
      data: devUser,
    })
  }

  await seedCustomCode(payload)
  await seedPages(payload)
}
