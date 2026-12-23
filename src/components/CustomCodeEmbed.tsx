import type { Payload } from 'payload'
import type { ReactNode } from 'react'

import { balanceHtml } from '../customCode/html.js'
import { snippetsFor } from '../customCode/load.js'
import { EmbedScripts } from './EmbedScripts.js'

export type CustomCodeEmbedProps = {
  payload: Payload
  /** The `snippet` value of a `customCodeBlock`: an id or a populated snippet. */
  snippet: { id: number | string } | null | number | string | undefined
}

/** One "Inside a page" snippet. Renders nothing when it is off or deleted. */
export const CustomCodeEmbed = async ({
  payload,
  snippet,
}: CustomCodeEmbedProps): Promise<ReactNode> => {
  const snippets = await snippetsFor(payload, 'CustomCodeEmbed', 'embed')
  const id = typeof snippet === 'object' ? snippet?.id : snippet
  const found = snippets.find((candidate) => String(candidate.id) === String(id))
  if (!found) {
    return null
  }
  return <EmbedScripts html={balanceHtml(found.code)} key={found.id} />
}
