'use client'

import { useMemo, type ReactElement } from 'react'

/** Code of one body placement. The browser runs its scripts when it reads the server HTML. */
export const BodyCode = ({ html }: { html: string }): ReactElement => {
  // Up to at least Next 16.2.3, React writes `innerHTML` again whenever this object changes, even
  // with the same string. A page refresh would then remove what the scripts had added.
  const content = useMemo(() => ({ __html: html }), [html])
  return (
    <div
      dangerouslySetInnerHTML={content}
      style={{ display: 'contents' }}
      suppressHydrationWarning
    />
  )
}
