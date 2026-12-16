# `@dsfiguer/payload-integration-manager`

Lets Payload developers declare the API keys a site needs, so editors fill them in on one admin page and server code reads them, encrypted at rest, instead of from environment variables.

![The Integrations page with one saved key and one key open for editing](https://raw.githubusercontent.com/dsfiguer/payload-integration-manager/main/docs/screenshot.jpg)

## Install

```sh
pnpm add @dsfiguer/payload-integration-manager
```

Needs Payload `>=3.49.0 <4`.

## Configuration

Declare the integrations with `defineIntegrations` and pass the result to `integrationManager`. From `test/fresh/payload.config.ts`:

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

| Option         | Type                                 | Default                                                               | Description                                                                                                                                                                 |
| -------------- | ------------------------------------ | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `access`       | `{ read?: Access; update?: Access }` | A logged-in user from the admin user collection (`config.admin.user`) | Who can open and save the page. Only `read` and `update` are accepted.                                                                                                      |
| `adminGroup`   | `string`                             | `'Settings'`                                                          | Admin navigation group of the page.                                                                                                                                         |
| `cacheSeconds` | `number`                             | `30`                                                                  | Seconds `get` keeps decrypted values in memory. A save on the same server clears them at once. `0` turns the cache off.                                                     |
| `disabled`     | `boolean`                            | `false`                                                               | `get` and `require` throw. The page, its fields and hooks stay registered, so values are still encrypted on save and the database schema and import map do not change.      |
| `integrations` | return of `defineIntegrations()`     | required                                                              | The integrations and their fields.                                                                                                                                          |
| `label`        | `string`                             | `'Integrations'`                                                      | Page title and navigation label.                                                                                                                                            |
| `slug`         | `string`                             | `'integrations'`                                                      | Slug of the global that stores the values. Lowercase letters, digits and hyphens, starting with a letter. Changing it makes stored values unreadable (see Troubleshooting). |

`defineIntegrations({ <integration>: { ... } })`. Integration keys and field names are camelCase letters and digits, starting with a letter, at most 32 characters. `id`, `createdAt`, `updatedAt` and `globalType` cannot be integration keys.

| Key                         | Type      | Default                     | Description                                                    |
| --------------------------- | --------- | --------------------------- | -------------------------------------------------------------- |
| `<integration>.description` | `string`  | none                        | Text shown on the integration's tab.                           |
| `<integration>.fields`      | `object`  | required                    | The keys of this integration. At least one.                    |
| `<integration>.label`       | `string`  | the integration key         | Tab label.                                                     |
| `fields.<name>.description` | `string`  | none                        | Text shown under the field.                                    |
| `fields.<name>.label`       | `string`  | the field name, title-cased | Field label.                                                   |
| `fields.<name>.required`    | `boolean` | `false`                     | Not enforced on save. `require()` throws when it has no value. |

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
      secretKey: { label: 'Secret key', required: true },
      webhookSecret: { label: 'Webhook secret' },
    },
    label: 'Stripe',
  },
  mailchimp: {
    description: 'Newsletter signup.',
    fields: {
      apiKey: { label: 'API key', required: true },
      serverPrefix: { label: 'Server prefix' },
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

## Troubleshooting

All values are encrypted with AES-256-GCM, with a key derived from `PAYLOAD_SECRET`. Each value is bound to its place: the `slug` option, the integration key and the field name. REST, GraphQL, the Local API and the admin only ever return `'••••••••'` for a set value and `null` for an empty one, so a lost value cannot be read back; enter it again.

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
