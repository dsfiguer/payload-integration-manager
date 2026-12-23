import { CustomCode } from '@dsfiguer/payload-integration-manager/rsc'
import config from '@payload-config'
import NextLink from 'next/link.js'
import { getPayload } from 'payload'
import type { ReactNode } from 'react'

// Under NodeNext, TypeScript types this default import as the whole CommonJS module. At run time it
// is the component.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const Link = NextLink as unknown as typeof NextLink.default

const SiteLayout = async ({ children }: { children: ReactNode }) => {
  const payload = await getPayload({ config })
  return (
    <html lang="en">
      <head>
        <CustomCode payload={payload} placement="head" />
      </head>
      <body>
        <CustomCode payload={payload} placement="bodyStart" />
        <nav>
          <Link href="/home">Home</Link> <Link href="/about">About</Link>
        </nav>
        {children}
        <CustomCode payload={payload} placement="bodyEnd" />
      </body>
    </html>
  )
}

export default SiteLayout
