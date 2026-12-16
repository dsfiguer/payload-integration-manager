# payload-integration-manager spec

## 1. Name and purpose
Package `@dsfiguer/payload-integration-manager`. Public repo.
The developer declares the integrations a site uses and the fields each one needs. Clients fill them in on one admin settings page. Secret fields are encrypted in the database. Server code reads values with `integrations.get()` instead of environment variables.

## 2. Config

Declaration, shared by the plugin and server code:

```ts
export const integrations = defineIntegrations({
  stripe: {
    label: 'Stripe',
    description: 'Payments.',
    fields: {
      secretKey: { type: 'secret', label: 'Secret key', required: true },
      mode: { type: 'select', options: ['test', 'live'], defaultValue: 'test' },
      accountId: { type: 'text' },
    },
  },
})

plugins: [integrationManager({ integrations })]

const { secretKey, mode } = await integrations.require(payload, 'stripe')
```

Plugin options:

| Option | Type | Default | What it does | Validation |
|---|---|---|---|---|
| `integrations` | return of `defineIntegrations` | required | The integrations and their fields | Must come from `defineIntegrations`, at least one integration |
| `slug` | `string` | `'integrations'` | Global slug | `^[a-z][a-z0-9-]*$`; no other global with that slug |
| `label` | `string` | `'Integrations'` | Page title and nav label | Non-empty |
| `adminGroup` | `string` | `'Settings'` | Nav group | Non-empty |
| `access` | `{ read?, update? }` (Payload access fns) | logged-in user | Who can open and save the page | Functions |
| `cacheSeconds` | `number` | `30` | How long `get` keeps decrypted values in memory. A save on this server clears it at once | Integer ≥ 0 |
| `disabled` | `boolean` | `false` | See behaviour | Boolean |

Integration (`defineIntegrations` key and value):

| Key | Type | Default | Validation |
|---|---|---|---|
| key (slug) | `string` | required | `^[a-z][a-zA-Z0-9]*$`, at most 32 chars, unique |
| `label` | `string` | key | Non-empty |
| `description` | `string` | none | |
| `fields` | object of fields | required | At least one field |

Field:

| Key | Type | Applies to | Validation |
|---|---|---|---|
| key (name) | `string` | all | `^[a-z][a-zA-Z0-9]*$`, at most 32 chars |
| `type` | `'secret' \| 'text' \| 'select' \| 'checkbox'` | all | One of these |
| `label` | `string` | all | Defaults to the key, title-cased |
| `description` | `string` | all | Shown under the field |
| `required` | `boolean` | all | Not enforced on save; `require()` checks it |
| `options` | `string[]` | select | Non-empty, unique |
| `defaultValue` | `string` / `boolean` | text, select, checkbox | Select: one of `options`. Not allowed on secret |

The generated Postgres enum name for each select, `enum_<slug>_<integration>_<field>` in snake case, must be at most 63 chars.

## 3. Behaviour
- Adds one global (`slug`) in `adminGroup`, with a tab per integration, in declaration order. Versions and drafts off.
- `secret` fields: one text column holding ciphertext `v1:<keyId>:<iv>:<tag>:<data>` (AES-256-GCM, key from `PAYLOAD_SECRET` via SHA-256 of a fixed context, random 12-byte IV). Not localized.
  - Read through REST, GraphQL, Local API or admin: returns `'••••••••'` when set, `null` when not. Never plaintext, never ciphertext.
  - Write: the mask or `undefined` keeps the stored value; `null` or `''` clears it; any other string is encrypted.
  - Admin uses the `SecretField` client component: shows Set or Not set, with Replace (password input), Clear and Cancel. The value never goes to the browser.
- `text`, `select`, `checkbox` are plain Payload fields.
- `integrations.get(payload, slug)` reads the global with `payload.db.findGlobal`, decrypts secrets and returns a typed object. A field never saved returns its `defaultValue` if it has one, else `null`. Cached per Payload instance for `cacheSeconds`; the global's `afterChange` clears the cache.
- `integrations.require(payload, slug)` is `get` plus a check that every `required` field has a value; return type has those fields non-null.
- `getIntegration(payload, slug)` untyped helper, exported for code that cannot import the declaration.
- No environment-variable fallback.
- `disabled: true`: the global, fields, hooks and import-map entry stay registered (so secrets are still encrypted on save); `get` and `require` throw.

## 4. Errors
Config (thrown at startup):
- `[@dsfiguer/payload-integration-manager] integrations: is required. Pass the result of defineIntegrations().`
- `[@dsfiguer/payload-integration-manager] integrations: has no integrations. Declare at least one.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>: invalid slug. Use camelCase letters and digits, starting with a letter, at most 32 characters.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields: has no fields. Declare at least one.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>: invalid name. Use camelCase letters and digits, starting with a letter, at most 32 characters.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.type: "<type>" is not supported. Use secret, text, select or checkbox.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.options: is empty. Give at least one option.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.defaultValue: "<value>" is not in options. Use one of the options.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.defaultValue: not allowed on a secret. Remove it.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>: database name "<name>" is longer than 63 characters. Use a shorter slug or field name.`
- `[@dsfiguer/payload-integration-manager] slug: invalid. Use lowercase letters, digits and hyphens, starting with a letter.`
- `[@dsfiguer/payload-integration-manager] slug: a global named "<slug>" already exists. Choose another slug.`
- `[@dsfiguer/payload-integration-manager] cacheSeconds: must be a whole number of 0 or more.`

Runtime:
- `[@dsfiguer/payload-integration-manager] get: unknown integration "<slug>". Declared: <list>.`
- `[@dsfiguer/payload-integration-manager] <slug>.<field>: cannot decrypt. PAYLOAD_SECRET has changed since it was saved. Enter the value again on the <label> page.`
- `[@dsfiguer/payload-integration-manager] <slug>: missing required <field list>. Fill them in on the <label> page.`
- `[@dsfiguer/payload-integration-manager] get: the plugin is disabled.`

## 5. Payload floor
`>=3.49.0 <4`. Uses `payload.db.findGlobal`, field hooks with `siblingDocWithLocales`, client Field components and `useField`; all present at 3.49.0 (payload-researcher, 2026-12-15).

## 6. Schema
One global. `HAS_DATABASE` on.

## 7. Admin UI
One client component, `SecretField`, at `@dsfiguer/payload-integration-manager/client#SecretField`. `HAS_ADMIN_UI` on.

## 8. Outside services
None.

## 9. Out of scope
- Environment-variable fallback.
- Test-connection buttons.
- Audit log.
- Revealing a secret in the admin.
- Key rotation (the ciphertext format keeps a key id so it can be added later).
- Per-tenant or per-locale credentials.
- Built-in definitions for specific services.
