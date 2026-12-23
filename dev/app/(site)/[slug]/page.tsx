import { CustomCodeEmbed } from '@dsfiguer/payload-integration-manager/rsc'
import config from '@payload-config'
import { notFound } from 'next/navigation.js'
import { getPayload } from 'payload'

const Page = async ({ params }: { params: Promise<{ slug: string }> }) => {
  const { slug } = await params
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'pages',
    depth: 0,
    limit: 1,
    where: { slug: { equals: slug } },
  })
  const page = docs[0]
  if (!page) {
    notFound()
  }
  return (
    <main>
      <h1>{page.title}</h1>
      {page.layout?.map((block) => (
        <CustomCodeEmbed key={block.id} payload={payload} snippet={block.snippet} />
      ))}
    </main>
  )
}

export default Page
