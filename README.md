# `@dsfiguer/payload-integration-manager`

Lets Payload developers declare the API keys a site needs, so editors fill them in on one admin page and server code reads them, encrypted at rest, instead of from environment variables, with an optional page where trusted users paste third-party code for the site to render.

![The Integrations page with one saved key and one key open for editing](https://raw.githubusercontent.com/dsfiguer/payload-integration-manager/main/docs/screenshot.jpg)

## Install

```sh
pnpm add @dsfiguer/payload-integration-manager
```

Needs Payload `>=3.49.0 <4` and Node.js 20.9 or later.

## Configuration

Declare the integrations with `defineIntegrations` and pass the result to `integrationManager`. From `test/fresh/payload.config.ts`, without its `customCode` option, which [Custom code](#custom-code) covers:

```ts
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineIntegrations, integrationManager } from '@dsfiguer/payload-integration-manager'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { buildConfig } from 'payload'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const integrations = defineIntegrations({
  stripe: {
    fields: {
      accountId: {},
      secretKey: { required: true },
    },
    label: 'Stripe',
  },
})

export default buildConfig({
  admin: {
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [{ slug: 'posts', fields: [] }],
  db: sqliteAdapter({
    client: { url: process.env.DATABASE_URI || process.env.DATABASE_URL || 'file:./fresh.db' },
  }),
  plugins: [integrationManager({ integrations })],
  secret: process.env.PAYLOAD_SECRET || 'fresh-install-secret',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
})
```

This adds an Integrations page under Settings in the admin, with one tab per integration. Every field is a string. The page never sends a saved value to the browser: it shows "Saved" or "Not set", and an Edit button to enter a new value or remove the saved one.

Run `payload generate:importmap` after adding the plugin, so the admin finds the `SecretField` component.

## Options

`integrationManager(options)`:

| Option         | Type                                 | Default                                                               | Description                                                                                                                                                                                             |
| -------------- | ------------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `access`       | `{ read?: Access; update?: Access }` | A logged-in user from the admin user collection (`config.admin.user`) | Who can open and save the page. Only `read` and `update` are accepted.                                                                                                                                  |
| `adminGroup`   | `string`                             | `'Settings'`                                                          | Admin navigation group of the page.                                                                                                                                                                     |
| `cacheSeconds` | `number`                             | `30`                                                                  | Seconds `get` keeps decrypted values in memory. A save on the same server clears them at once. `0` turns the cache off.                                                                                 |
| `customCode`   | `CustomCodeOptions`                  | not set, the feature is off                                           | Adds the Custom code page. See the `customCode` table below and [Custom code](#custom-code).                                                                                                            |
| `disabled`     | `boolean`                            | `false`                                                               | `get` and `require` throw, and custom code is not rendered. The page, its fields and hooks stay registered, so values are still encrypted on save and the database schema and import map do not change. |
| `integrations` | return of `defineIntegrations()`     | required                                                              | The integrations and their fields.                                                                                                                                                                      |
| `label`        | `string`                             | `'Integrations'`                                                      | Page title and navigation label.                                                                                                                                                                        |
| `slug`         | `string`                             | `'integrations'`                                                      | Slug of the global that stores the values. Lowercase letters, digits and hyphens, starting with a letter. Changing it makes stored values unreadable (see Troubleshooting).                             |

`defineIntegrations({ <integration>: { ... } })`. Integration keys and field names are camelCase letters and digits, starting with a letter, at most 32 characters. `id`, `createdAt`, `updatedAt` and `globalType` cannot be integration keys.

| Key                           | Type                                           | Default                     | Description                                                                                                                                                                                       |
| ----------------------------- | ---------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<integration>.description`   | `string`                                       | none                        | Text shown on the integration's tab.                                                                                                                                                              |
| `<integration>.fields`        | `object`                                       | required                    | The keys of this integration. At least one.                                                                                                                                                       |
| `<integration>.label`         | `string`                                       | the integration key         | Tab label.                                                                                                                                                                                        |
| `fields.<name>.description`   | `string`                                       | none                        | Text shown under the field.                                                                                                                                                                       |
| `fields.<name>.documentation` | `{ url }`, `{ notes, writtenOn }` or all three | none                        | How to get the value. Adds a "How to acquire" link under the field that opens a pop-up. See [Explain how to get a value](#explain-how-to-get-a-value).                                            |
| `documentation.url`           | `string`                                       | none                        | Address of the service's own instructions.                                                                                                                                                        |
| `documentation.notes`         | `string`                                       | none                        | Your own notes, as Markdown.                                                                                                                                                                      |
| `documentation.writtenOn`     | `string`                                       | required with `notes`       | The day you wrote the notes, as `YYYY-MM-DD`.                                                                                                                                                     |
| `fields.<name>.label`         | `string`                                       | the field name, title-cased | Field label.                                                                                                                                                                                      |
| `fields.<name>.required`      | `boolean`                                      | `false`                     | Not enforced on save. `require()` throws when it has no value.                                                                                                                                    |
| `fields.<name>.variable`      | `string`                                       | none                        | Name of the variable in the service's documentation, shown next to the label. See [Show the variable name from a service's documentation](#show-the-variable-name-from-a-services-documentation). |

`customCode`:

| Key             | Type                                                | Default                                                               | Description                                                                                                     |
| --------------- | --------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `access.manage` | `Access`                                            | required                                                              | Who can create, edit, reorder, delete and see versions of snippets. These users can run any script on the site. |
| `access.read`   | `Access`                                            | A logged-in user from the admin user collection (`config.admin.user`) | Who can see snippets in the admin and pick one in a page.                                                       |
| `placements`    | `('head' \| 'bodyStart' \| 'bodyEnd' \| 'embed')[]` | required                                                              | The placements the site renders. The admin offers only these.                                                   |
| `slug`          | `string`                                            | `'custom-code'`                                                       | Slug of the collection that stores the snippets. Lowercase letters, digits and hyphens, starting with a letter. |

`customCodeBlock(options)`:

| Key          | Type     | Default         | Description                                                                       |
| ------------ | -------- | --------------- | --------------------------------------------------------------------------------- |
| `relationTo` | `string` | `'custom-code'` | Slug of the snippet collection. Must match `customCode.slug`.                     |
| `slug`       | `string` | `'customCode'`  | Slug of the block. Letters, digits and hyphens, starting with a lowercase letter. |

## Compatibility

| Payload                        | Database            | Where        |
| ------------------------------ | ------------------- | ------------ |
| 3.49.0                         | SQLite              | local and CI |
| 3.65.0, 3.73.0, 3.83.0, 3.90.0 | SQLite              | CI           |
| 3.96.0                         | SQLite              | local and CI |
| 3.96.0                         | PostgreSQL, MongoDB | CI           |
| 3.96.0, fresh project          | SQLite              | local and CI |

## Recipes

### Read credentials in server code

Put the declaration in its own file so the config and server code import the same object. From `dev/integrations.ts`:

```ts
import { defineIntegrations } from '@dsfiguer/payload-integration-manager'

export const integrations = defineIntegrations({
  stripe: {
    description: 'Payments.',
    fields: {
      accountId: { label: 'Account ID' },
      secretKey: {
        documentation: {
          notes: `
            1. Log in to the [Stripe dashboard](https://dashboard.stripe.com/apikeys) as the site's owner.
            2. Under **Standard keys**, find the row named "Secret key".
            3. Copy the key. It starts with \`sk_live_\`, or \`sk_test_\` for a test account.
          `,
          url: 'https://docs.stripe.com/keys',
          writtenOn: '2026-12-23',
        },
        label: 'Secret key',
        required: true,
        variable: 'STRIPE_SECRET_KEY',
      },
      webhookSecret: {
        documentation: { url: 'https://docs.stripe.com/webhooks' },
        label: 'Webhook secret',
        variable: 'STRIPE_WEBHOOK_SECRET',
      },
    },
    label: 'Stripe',
  },
  mailchimp: {
    description: 'Newsletter signup.',
    fields: {
      apiKey: { label: 'API key', required: true, variable: 'MAILCHIMP_API_KEY' },
      serverPrefix: {
        documentation: {
          notes: 'The part after the dash at the end of the API key, such as `us19`.',
          writtenOn: '2026-12-23',
        },
        label: 'Server prefix',
      },
    },
    label: 'Mailchimp',
  },
})
```

`integrations.get(payload, slug)` returns every field of one integration, decrypted, with `null` for a field that is not set. `integrations.require(payload, slug)` returns the same object, but throws when a field declared `required: true` has no value. Its return type has those fields as `string`, not `string | null`. From `dev/int.spec.ts`:

```ts
const stripe = await integrations.require(payload, 'stripe')
const client = new StripeClient(stripe.secretKey)

const mailchimp = await integrations.get(payload, 'mailchimp')
if (mailchimp.apiKey === null) {
  throw new Error('Mailchimp is not set up yet.')
}
const newsletterKey = mailchimp.apiKey
```

Use `get` when the code can run without the integration, and `require` when it cannot. Code that cannot import the declaration can call `getIntegration(payload, slug)` from the package; it returns the same values without the field types.

There is no fallback to environment variables.

### Explain how to get a value

Set `documentation` on a field to tell editors where to find its value. A "How to acquire" link under the field opens a pop-up. A field without it has no link.

Services change these steps, so link to the service's own instructions. The service keeps that page up to date, and you do not have to. From `dev/integrations.ts`:

```ts
webhookSecret: {
  documentation: { url: 'https://docs.stripe.com/webhooks' },
  label: 'Webhook secret',
  variable: 'STRIPE_WEBHOOK_SECRET',
},
```

Add `notes` only for what the official page cannot know, such as which account to log in to. Notes need `writtenOn`, the day you wrote them:

```ts
secretKey: {
  documentation: {
    notes: `
      1. Log in to the [Stripe dashboard](https://dashboard.stripe.com/apikeys) as the site's owner.
      2. Under **Standard keys**, find the row named "Secret key".
      3. Copy the key. It starts with \`sk_live_\`, or \`sk_test_\` for a test account.
    `,
    url: 'https://docs.stripe.com/keys',
    writtenOn: '2026-12-23',
  },
  label: 'Secret key',
  required: true,
  variable: 'STRIPE_SECRET_KEY',
},
```

![The pop-up for the Stripe secret key, with the official link, the notes and their date](https://raw.githubusercontent.com/dsfiguer/payload-integration-manager/main/docs/documentation.jpg)

The pop-up shows that date, says the steps may have changed since, and sends people to the official instructions. Without a `url`, it tells them to ask the people who run the site.

The notes are Markdown. Links open in a new tab, and raw HTML is shown as text. Start notes of several lines on a new line, as above, so that the indentation of your code is removed. Text that starts right after the backtick keeps its indentation, which can break lists.

Everyone who can open the page can read the notes, so do not put a secret in them.

### Let people on the site correct the instructions

![Instructions marked as out of date, with the buttons to edit them or remove the mark](https://raw.githubusercontent.com/dsfiguer/payload-integration-manager/main/docs/documentation-marked.jpg)

You write the instructions once. After that, the people who run the site can keep them right without you. In the pop-up, everyone who can save the page can:

- Choose "Mark as out of date". A note with their name and the date appears in the pop-up, and "Marked as out of date" next to the link. The mark goes away when someone edits the instructions, when you change them in the config, or when someone chooses "Remove the mark". Nobody is sent a message.
- Choose "Edit instructions" to change the steps and the link. The pop-up then shows their version, with the name of the last editor and the date, and says that the developer wrote only the original.
- Choose "Show the original" in an edited version to read yours, and "Restore the original" to go back to it. That deletes the edited version.

An edited version stays when you change `documentation` in the config. Your new text is then what "Show the original" shows.

There is nothing to turn on. A field without `documentation` has no pop-up, so it has nothing to edit. Someone who can open the page but not save it sees the marks and the edited versions, without the buttons and the names.

Changes are stored in a hidden collection named after the `slug` option, `integrations-documentation` by default. On a production SQL database, create and run a migration after you add or update the plugin.

### Show the variable name from a service's documentation

Setup guides often call a key `MAILCHIMP_API_KEY`, while the admin shows a label such as "API key". Set `variable` on a field to show both. From `dev/integrations.ts`:

```ts
apiKey: { label: 'API key', required: true, variable: 'MAILCHIMP_API_KEY' },
```

The name is only shown. The plugin does not read an environment variable with that name, and does not work the name out from the field name.

Pass the name in quotes, never `process.env.MAILCHIMP_API_KEY`. That would pass the secret itself, and the admin would show it.

### Custom access

By default only logged-in users from the admin user collection can open and save the page. Pass `access` to choose who can. From `dev/int.spec.ts`:

```ts
const editorAccess: Access = ({ req }) => req.user?.email.endsWith('@editors.example.test') === true
```

```ts
integrationManager({
  integrations,
  access: { read: editorAccess, update: editorAccess },
}),
```

`read` controls who opens the page and `update` controls who saves it. Reads only ever return the masked value, so `read` does not give access to the plaintext.

### Custom code

![A chat snippet on the Custom code page, placed at the end of the body](https://raw.githubusercontent.com/dsfiguer/payload-integration-manager/main/docs/custom-code.jpg)

`customCode` adds a Custom code page to the admin. Trusted users paste code from other services there, such as an analytics tag or a chat widget, and the site renders it. The feature is off until you set the option.

**Give `manage` only to people you trust with full admin access.** A snippet can do anything the site's own scripts can. When the admin is on the same domain as the site, as in the setup below, a snippet can act as a logged-in admin who visits the site.

Snippets are public. They are not encrypted or masked, so never paste a secret key into one.

#### 1. Turn it on in the config

From `dev/customCode.int.spec.ts`:

```ts
integrationManager({
  customCode: {
    access: { manage: ({ req }) => req.user?.role === 'admin' },
    placements: ['head', 'bodyStart', 'bodyEnd', 'embed'],
  },
  integrations,
}),
```

This `manage` function needs a `role` field on your users with an `admin` value. Any Payload access function works; return `true` only for the users who may add scripts.

List in `placements` only what your site renders. The plugin cannot tell whether a listed placement is really in the layout, so the admin offers it either way, and a snippet saved there does not show up. The admin labels are Head (`head`), Start of body (`bodyStart`), End of body (`bodyEnd`) and Inside a page (`embed`).

Turning the feature on changes the database schema, and so does adding the block in step 3. On a production SQL database, create and run a migration. Changing `placements` later needs none.

#### 2. Render site-wide snippets in the root layout

Leave out the `<CustomCode>` of any placement you did not list; rendering one that is not listed throws. From `dev/app/(site)/layout.tsx`, without its navigation links:

```tsx
import { CustomCode } from '@dsfiguer/payload-integration-manager/rsc'
import config from '@payload-config'
import { getPayload } from 'payload'
import type { ReactNode } from 'react'

const SiteLayout = async ({ children }: { children: ReactNode }) => {
  const payload = await getPayload({ config })
  return (
    <html lang="en">
      <head>
        <CustomCode payload={payload} placement="head" />
      </head>
      <body>
        <CustomCode payload={payload} placement="bodyStart" />
        {children}
        <CustomCode payload={payload} placement="bodyEnd" />
      </body>
    </html>
  )
}

export default SiteLayout
```

Snippets run in the order of the list in the admin; drag a row to change it. Site-wide scripts run once per full page load, not again when a visitor follows a link inside the site.

#### 3. Add the block to your pages

Steps 3 and 4 are only for the `embed` placement. `customCodeBlock()` lets a page editor choose an "Inside a page" snippet. Page editors cannot write code; only `manage` users can. The block also works in the `BlocksFeature` of the Lexical editor. If you set `customCode.slug`, pass the same value as `relationTo`. From `dev/payload.config.ts`:

```ts
{
  slug: 'pages',
  access: { read: () => true },
  admin: { useAsTitle: 'title' },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', index: true, required: true, unique: true },
    { name: 'layout', type: 'blocks', blocks: [customCodeBlock()] },
  ],
},
```

Import `customCodeBlock` from `@dsfiguer/payload-integration-manager`.

#### 4. Render the block in the page

`snippet` takes an id or a populated snippet. The component renders nothing when the snippet is off or deleted. From `dev/app/(site)/[slug]/page.tsx`:

```tsx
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
```

Here `layout` holds only this block. If yours holds others, render `CustomCodeEmbed` only for blocks whose `blockType` is `customCode`.

Unlike site-wide scripts, the scripts of an embed run again each time a visitor reaches the page through a link inside the site.

#### Limits

- A snippet can act as a logged-in admin when the admin shares the site's domain, as described above.
- The plugin cannot tell whether a listed placement is really in the layout.
- There is no cookie consent. Snippets run for every visitor.
- A site-wide snippet runs on every page that uses the layout. You cannot choose pages for it.
- CSP nonces are not added to scripts.
- The site must run in the same Next.js app as Payload. A separate front end is not supported.
- What an embed's script did is not undone when the visitor leaves the page.
- Code that uses `document.write` or waits for the page's load event does not work after navigation inside the site.

## Troubleshooting

All integration values are encrypted with AES-256-GCM, with a key derived from `PAYLOAD_SECRET`. Each value is bound to its place: the `slug` option, the integration key and the field name. REST, GraphQL, the Local API and the admin only ever return `'••••••••'` for a set value and `null` for an empty one, so a lost value cannot be read back; enter it again.

### PAYLOAD_SECRET has changed

```
[@dsfiguer/payload-integration-manager] stripe.secretKey: cannot decrypt. PAYLOAD_SECRET has changed since it was saved. Enter the value again on the Integrations page.
```

The value was saved under another `PAYLOAD_SECRET`. Set the old secret back, or open the page in the admin and enter the value again.

### The stored value was changed or moved

```
[@dsfiguer/payload-integration-manager] stripe.webhookSecret: cannot decrypt. The stored value was changed or moved, for example by renaming the slug option. Enter the value again on the Integrations page.
```

The value no longer matches the place it was saved to. This happens when you rename the `slug` option, an integration key or a field name, or when the database row was edited by hand. Undo the rename, or enter the value again on the page.

### The documentation collection already exists

```
[@dsfiguer/payload-integration-manager] slug: the plugin stores edited instructions in a collection named "integrations-documentation", which already exists. Choose another slug.
```

One of your collections has the name the plugin uses for edited instructions. Rename your collection. If you change the `slug` option instead, saved values can no longer be read.

### The pop-up could not check for changes

```
Could not check whether someone on this site changed these instructions.
```

The pop-up shows your original instructions, because the request for edited ones failed. Reload the page. If the message stays, look in the server log; on a SQL database, a missing migration for the `integrations-documentation` collection is a likely cause.

### Someone else changed the instructions

```
Someone else changed these instructions in the meantime. Copy your text, choose Cancel, and edit the new version.
```

Two people edited the same instructions. The first save is kept, and the second is refused so that it does not overwrite it.

### Missing required values

```
[@dsfiguer/payload-integration-manager] stripe: missing required secretKey. Fill them in on the Integrations page.
```

`require()` found a field declared `required: true` with no value. Fill it in on the page, or use `get()` and handle `null`.

### The plugin is disabled

```
[@dsfiguer/payload-integration-manager] get: the plugin is disabled.
```

`get` and `require` throw while `disabled` is `true`. Remove the option to read values again.

### A snippet is saved but not on the site

There is no error for this. Check, in this order:

- The snippet is enabled, and the plugin's `disabled` option is not `true`.
- The layout renders `<CustomCode>` for the snippet's placement. For an "Inside a page" snippet, the page has the block and renders `<CustomCodeEmbed>`.
- The snippet was saved in the admin. A save there refreshes static pages. A save from a script or job outside Next.js does not, so static pages show the change at their next revalidation or build. Saving any snippet in the admin also refreshes them.

### In development, a hydration error appears and an embed runs twice

Under `next dev`, some page loads log "Hydration failed because the server rendered HTML didn't match the client", and React rebuilds the page. The scripts of embeds then run a second time. It comes from how React loads components inside `<head>` in development. A production build did not do this in 150 test loads; check there before you look for a fault in a snippet.

### The placement is not listed

```
[@dsfiguer/payload-integration-manager] CustomCode: placement "bodyEnd" is not in customCode.placements. Add it.
```

The layout renders a placement that the config does not list. Add it to `placements`, or remove the component. `CustomCodeEmbed` shows the same error for `embed`.

### Head code is refused

```
Head code cannot contain <div>. Use only script, style, link, meta and noscript, or choose a body placement.
```

```
Head code cannot contain text outside a tag. Use only script, style, link, meta and noscript, or choose a body placement.
```

```
Head code cannot use the onload attribute. Choose a body placement.
```

Browsers end `<head>` at the first tag that does not belong there, and React drops `on...` attributes. Choose "Start of body" or "End of body" for this code. If the service gives you one part for the head and one for the body, save them as two snippets. For text outside a tag, first check that you did not copy a line of instructions with the code.

### A tag never closes

```
This code has a tag that never closes and would hide the rest of the page. Check that you copied all of it.
```

Copy the whole code from the service again and replace what is in the field.

### A snippet cannot change placement

```
A snippet cannot move to or from "Inside a page". Create a new snippet instead.
```

Pages may already use the snippet. Create a new one with the placement you want, then turn the old one off. Head, Start of body and End of body can be swapped freely.

```
The site does not render this placement.
```

The placement is not in `placements`. Choose another one, or ask the developer to render it in the site and add it to the option.
