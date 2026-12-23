'use client'

import { useEffect, useMemo, useRef, useSyncExternalStore, type ReactElement } from 'react'

const subscribe = (): (() => void) => () => {}

const executableTypes = new Set([
  '',
  'application/ecmascript',
  'application/javascript',
  'application/x-javascript',
  'module',
  'text/ecmascript',
  'text/javascript',
])

const isExecutedByTheBrowser = (script: HTMLScriptElement): boolean =>
  !script.noModule && executableTypes.has(script.type.trim().toLowerCase())

const loadedOrFailed = (script: HTMLScriptElement): Promise<void> =>
  new Promise((resolve) => {
    script.addEventListener('load', () => resolve(), { once: true })
    script.addEventListener('error', () => resolve(), { once: true })
  })

/** Scripts set through `innerHTML` never run. A new element with the same content does. */
const runScripts = async (container: HTMLElement): Promise<void> => {
  for (const inert of container.querySelectorAll('script')) {
    // The visitor left the page, or the code was replaced, while an earlier script was loading.
    if (!inert.isConnected) {
      return
    }
    const script = document.createElement('script')
    for (const attribute of inert.attributes) {
      // `setAttribute` throws on names the HTML parser accepts, such as the `"` of a stray quote.
      const copy = attribute.cloneNode()
      if (copy instanceof Attr) {
        script.setAttributeNode(copy)
      }
    }
    script.textContent = inert.textContent
    let finished: Promise<void> | undefined
    if (script.hasAttribute('src') && !script.hasAttribute('async')) {
      script.async = false
      // A script the browser skips fires neither event.
      finished = isExecutedByTheBrowser(script) ? loadedOrFailed(script) : undefined
    }
    inert.replaceWith(script)
    // Each script may depend on the one before it.
    // oxlint-disable-next-line no-await-in-loop
    await finished
  }
}

export const EmbedScripts = ({ html }: { html: string }): ReactElement => {
  const container = useRef<HTMLDivElement>(null)
  // The server snapshot is used while hydrating, the client one when React builds the element here.
  const isServerHtml = useSyncExternalStore(
    subscribe,
    () => false,
    () => true,
  )
  // The browser has already run the scripts of server HTML.
  const lastRunHtml = useRef(isServerHtml ? html : undefined)
  // React writes `innerHTML` again whenever this object changes, which would undo what the scripts did.
  const content = useMemo(() => ({ __html: html }), [html])

  useEffect(() => {
    if (container.current && lastRunHtml.current !== html) {
      lastRunHtml.current = html
      void runScripts(container.current)
    }
  }, [html])

  return (
    <div
      dangerouslySetInnerHTML={content}
      ref={container}
      style={{ display: 'contents' }}
      suppressHydrationWarning
    />
  )
}
