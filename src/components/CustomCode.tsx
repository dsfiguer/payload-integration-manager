import type { Payload } from 'payload'
import { createElement, type ReactNode } from 'react'

import { balanceHtml, headElements } from '../customCode/html.js'
import { snippetsFor } from '../customCode/load.js'
import type { CustomCodePlacement } from '../customCode/options.js'
import { BodyCode } from './BodyCode.js'

export type CustomCodeProps = {
  payload: Payload
  placement: Exclude<CustomCodePlacement, 'embed'>
}

/** The enabled snippets of one site-wide placement, in list order. */
export const CustomCode = async ({ payload, placement }: CustomCodeProps): Promise<ReactNode> => {
  const snippets = await snippetsFor(payload, 'CustomCode', placement)
  if (placement === 'head') {
    return snippets.flatMap((snippet) =>
      headElements(snippet.code).map(({ props, tag }, position) =>
        createElement(tag, { ...props, key: `${snippet.id}:${position}` }),
      ),
    )
  }
  return snippets.map((snippet) => <BodyCode html={balanceHtml(snippet.code)} key={snippet.id} />)
}
