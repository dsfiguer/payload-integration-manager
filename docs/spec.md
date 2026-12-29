# payload-integration-manager spec

## 1. Name and purpose

Package `@dsfiguer/payload-integration-manager`. Public repo.
The developer declares the integrations a site uses and the keys each one needs. Clients fill them in on one admin settings page. Every value is a string and is encrypted in the database. Server code reads values with `integrations.get()` instead of environment variables.

Optionally adds a Custom code page where trusted users paste third-party code, shown on the whole site or inside a page (section 10).

## 2. Config

Declaration, shared by the plugin and server code:

```ts
export const integrations = defineIntegrations({
  stripe: {
    label: 'Stripe',
    description: 'Payments.',
    fields: {
      secretKey: { label: 'Secret key', required: true },
      webhookSecret: { label: 'Webhook secret' },
      accountId: {},
    },
  },
})

plugins: [integrationManager({ integrations })]

const { secretKey, accountId } = await integrations.require(payload, 'stripe')
```

Plugin options:

| Option         | Type                                      | Default                                                   | What it does                                                                             | Validation                                                    |
| -------------- | ----------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `integrations` | return of `defineIntegrations`            | required                                                  | The integrations and their fields                                                        | Must come from `defineIntegrations`, at least one integration |
| `slug`         | `string`                                  | `'integrations'`                                          | Global slug                                                                              | `^[a-z][a-z0-9-]*$`; no other global with that slug           |
| `label`        | `string`                                  | `'Integrations'`                                          | Page title and nav label                                                                 | Non-empty                                                     |
| `adminGroup`   | `string`                                  | `'Settings'`                                              | Nav group                                                                                | Non-empty                                                     |
| `access`       | `{ read?, update? }` (Payload access fns) | user from the admin user collection (`config.admin.user`) | Who can open and save the page                                                           | Functions                                                     |
| `cacheSeconds` | `number`                                  | `30`                                                      | How long `get` keeps decrypted values in memory. A save on this server clears it at once | Integer ≥ 0                                                   |
| `disabled`     | `boolean`                                 | `false`                                                   | See behaviour                                                                            | Boolean                                                       |
| `customCode`   | object                                    | not set: feature off                                      | Section 10                                                                               | Section 10                                                    |

Integration (`defineIntegrations` key and value):

| Key           | Type             | Default  | Validation                                                                                          |
| ------------- | ---------------- | -------- | --------------------------------------------------------------------------------------------------- |
| key (slug)    | `string`         | required | `^[a-z][a-zA-Z0-9]*$`, at most 32 chars, unique; not `id`, `createdAt`, `updatedAt` or `globalType` |
| `label`       | `string`         | key      | Non-empty                                                                                           |
| `description` | `string`         | none     |                                                                                                     |
| `fields`      | object of fields | required | At least one field                                                                                  |

Field (an encrypted key/value; there is no type):

| Key             | Type      | Validation                                                                                                                                                                                                                 |
| --------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| key (name)      | `string`  | `^[a-z][a-zA-Z0-9]*$`, at most 32 chars                                                                                                                                                                                    |
| `label`         | `string`  | Non-empty. Defaults to the key, title-cased                                                                                                                                                                                |
| `description`   | `string`  | Shown under the field                                                                                                                                                                                                      |
| `required`      | `boolean` | Not enforced on save; `require()` checks it                                                                                                                                                                                |
| `variable`      | `string`  | `^[A-Za-z_][A-Za-z0-9_]*$`. Shown next to the label                                                                                                                                                                        |
| `documentation` | object    | `{ url }`, `{ notes, writtenOn }` or all three. `url`: `http` or `https`. `notes`: non-empty Markdown. `writtenOn`: `YYYY-MM-DD`, required with `notes` and refused without. Opens in a pop-up from a link under the field |

The generated Postgres column name for each field, `<integration>_<field>` in snake case, must be at most 63 chars.

Unknown keys are rejected in the plugin options, in each integration, in each field (a `type`, `options` or `defaultValue` key is unknown) and in `access` (only `read` and `update`), with a "Did you mean" hint when one is close.

## 3. Behaviour

- Adds one global (`slug`) in `adminGroup`, with a tab per integration, in declaration order. Versions and drafts off.
- Every field is one text column holding ciphertext `v1:<keyId>:<iv>:<tag>:<data>` (AES-256-GCM, random 12-byte IV, 16-byte tag; key from `PAYLOAD_SECRET` via HKDF-SHA256 with info `payload-integration-manager:v1`; `<globalSlug>.<integration>.<field>` is authenticated as AAD, so a value copied to another field does not decrypt). Not localized.
  - Renaming the `slug` option, an integration key or a field name changes the authenticated location, so stored values stop decrypting and must be entered again.
  - Read through REST, GraphQL, Local API or admin: returns `'••••••••'` when set, `null` when not. Never plaintext, never ciphertext.
  - Write: the mask or `undefined` keeps the stored value; `null` or `''` clears it; any other string is encrypted.
  - Admin uses the `SecretField` client component, styled like a Payload text input. At rest each key shows a read-only box with dots and "Saved", or "Not set", and an Edit button beside it. Edit turns the box into a password input with Save (saves the page; Enter does the same; disabled while empty) and Cancel beside it, and, when a value is saved, a "Remove saved value" link below. Remove sets `null`; the box shows "Will be removed on save" with Undo. After a save the field returns to rest. The value never goes to the browser.
- `integrations.get(payload, slug)` reads the global with `payload.db.findGlobal`, decrypts every value and returns an object with `string | null` per key (`null` when not set). Cached per Payload instance for `cacheSeconds`; the global's `afterChange` clears the cache. `afterChange` runs before the transaction commits, so a read that starts within 2 seconds after a save is returned but not cached.
- `integrations.require(payload, slug)` is `get` plus a check that every `required` field has a value; return type has those keys as `string`.
- `getIntegration(payload, slug)` untyped helper, exported for code that cannot import the declaration.
- `variable` is the name the service's documentation uses, such as `STRIPE_SECRET_KEY`. The admin shows it in small monospace text next to the label, which stays the main text. Display only: never derived from the keys, and never read from the environment. Without it, only the label shows.
- `documentation` tells editors how to get a value. Services change these steps, and nobody maintains the config after a site is handed over, so the service's own page (`url`) is the main source and the developer's `notes` always carry their date. No warning appears when notes get old. A field that has `documentation` shows a "How to acquire" link under the box, which opens a `<dialog>`: the "Official instructions" link with its host name, the notes, then "Written on December 23, 2026. The company may have changed these steps since. If they don't match, follow the official instructions." Without `url` the last part is "These steps may have changed since. If they don't match, ask the people who run this site." The dialog is titled with the label and `variable`. A field without `documentation` has no link. The pop-up opens at the top, with focus on its title. Opening the notes keeps what was typed in the field.
  - `notes` are rendered to HTML on the server with `marked` (runtime dependency, no dependencies of its own, not sent to the browser). When the text starts with a blank line, as in a template literal, the indentation its lines share is removed first. Headings start at `h3`, under the pop-up's `h2`. Raw HTML is shown as text. Links open in a new tab; a link that is not `http`, `https`, `mailto` or relative becomes plain text.
- Instructions changed on the site. The developer is responsible only for the first version of the instructions; the people who run the site can mark or replace them in the pop-up.
  - "Mark as out of date" stores who and when. The pop-up shows it, and "Marked as out of date" stands next to the link. No message is sent. A mark belongs to one text (a hash of notes, link and `writtenOn`), so it ends when the text is edited or the developer changes it, and is back when that same text is restored. "Remove the mark" deletes it.
  - "Edit instructions" opens the steps as Markdown and the link. Saving stores a copy that replaces the developer's, with "Edited on this site by <name> on <date>. The developer of the site wrote only the original." Line breaks are kept. At least one of the two is needed; the link must be `http` or `https`; at most 5,000 characters. Images are shown as links, because an image would tell its host who opens the pop-up. Closing the pop-up while editing keeps the text.
  - "Show the original" shows the developer's current text, and "Restore the original" deletes the edited copy after a confirmation. A later change in the config does not replace an edited copy.
  - Who: the global's own `access.read` to see, `access.read` and `access.update` to change. The name is the user's `useAsTitle` field, email or username, stored as text, and shown only to people who can change the instructions.
  - Every change names the version it was based on. If the text has changed since, it is refused with status 409. Two changes to an already changed text that arrive in the same instant can both pass; the last one stays.
  - Endpoints on the global: `GET` and `POST /api/globals/<slug>/documentation`. The browser loads all states with one request.
- No environment-variable fallback.
- `disabled: true`: the global, fields, hooks and import-map entry stay registered (so values are still encrypted on save); `get` and `require` throw.

## 4. Errors

Config (thrown at startup):

- `[@dsfiguer/payload-integration-manager] integrations: is required. Pass the result of defineIntegrations().`
- `[@dsfiguer/payload-integration-manager] integrations: has no integrations. Declare at least one.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>: invalid slug. Use camelCase letters and digits, starting with a letter, at most 32 characters.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>: "<slug>" is a field Payload adds to every global. Choose another slug. Reserved: id, createdAt, updatedAt, globalType.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields: has no fields. Declare at least one.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>: invalid name. Use camelCase letters and digits, starting with a letter, at most 32 characters.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.<key>: unknown key. Did you mean "<key>"? Valid keys: <list>.` (also on `integrations.<slug>.<key>` and `access.<key>`; a field's valid keys are label, description, documentation, required, variable)
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.documentation: expected an object, received <kind>. Pass { url } with the official instructions, { notes, writtenOn } with your own, or all three.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.documentation: has no url or notes. Pass { url } with the official instructions, { notes, writtenOn } with your own, or all three.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.documentation.url: expected a web address, received <value>. Pass the full address, such as https://docs.stripe.com/keys.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.documentation.notes: expected a non-empty string, received <kind>. Pass the notes as Markdown.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.documentation.writtenOn: is required with notes. Pass the day you wrote them, as YYYY-MM-DD.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.documentation.writtenOn: is the date of the notes, and there are none. Add notes or leave it out.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.documentation.writtenOn: expected a date, received <value>. Pass the day you wrote the notes, as YYYY-MM-DD.`
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>.variable: invalid name. Pass the variable's name, not its value: letters, digits and underscores, such as STRIPE_SECRET_KEY.` (never repeats the string, which may be a secret; for other types the problem is `expected a string, received <kind>`)
- `[@dsfiguer/payload-integration-manager] integrations.<slug>.fields.<field>: database name "<name>" is longer than 63 characters. Use a shorter slug or field name.`
- `[@dsfiguer/payload-integration-manager] slug: invalid. Use lowercase letters, digits and hyphens, starting with a letter.`
- `[@dsfiguer/payload-integration-manager] slug: a global named "<slug>" already exists. Choose another slug.`
- `[@dsfiguer/payload-integration-manager] slug: the plugin stores edited instructions in a collection named "<slug>-documentation", which already exists. Choose another slug.`
- `[@dsfiguer/payload-integration-manager] cacheSeconds: received <value>. Pass a whole number of seconds, 0 to turn the cache off.`
- `[@dsfiguer/payload-integration-manager] integrationManager: registered more than once. Add it to plugins once.`

Runtime:

- `[@dsfiguer/payload-integration-manager] get: unknown integration "<slug>". Declared: <list>.`
- `[@dsfiguer/payload-integration-manager] <slug>.<field>: cannot decrypt. PAYLOAD_SECRET has changed since it was saved. Enter the value again on the <label> page.`
- `[@dsfiguer/payload-integration-manager] <slug>.<field>: cannot decrypt. The stored value was changed or moved, for example by renaming the slug option. Enter the value again on the <label> page.` (the key id matches but authentication fails)
- `[@dsfiguer/payload-integration-manager] <slug>: missing required <field list>. Fill them in on the <label> page.`
- `[@dsfiguer/payload-integration-manager] get: the plugin is disabled.`
- `[@dsfiguer/payload-integration-manager] integrationManager: registered more than once. Add it to plugins once.` (also thrown by `get` if two marked globals reach runtime)

## 5. Payload floor

`>=3.49.0 <4`. Uses `payload.db.findGlobal`, field hooks with `siblingDocWithLocales`, client Field components and `useField`; all present at 3.49.0 (payload-researcher, 2026-12-15).

## 6. Schema

One global; one hidden collection, `<slug>-documentation`, closed to REST and left out of GraphQL, with one row per field whose instructions were marked or edited; and one collection with versions when `customCode` is set. `HAS_DATABASE` on.

## 7. Admin UI

Two client components at `@dsfiguer/payload-integration-manager/client`: `SecretField`, and `HideLanguageMenu` on the Custom code list and edit pages. `HAS_ADMIN_UI` on.

The settings page and the Custom code pages hide Payload's content language menu, because nothing on them is translated.

## 8. Outside services

None.

## 9. Out of scope

- Environment-variable fallback.
- Test-connection buttons.
- Audit log, and older versions of edited instructions.
- Sending the developer a message when instructions are marked.
- Adding instructions on the site to a field that has none in the config.
- Revealing a secret in the admin.
- Key rotation (the ciphertext format keeps a key id so it can be added later).
- Per-tenant or per-locale credentials.
- Built-in definitions for specific services.
- For custom code, see 10.8.

## 10. Custom code

Off unless `customCode` is set. Snippets are public: not encrypted, not masked.

### 10.1 Config

```ts
plugins: [
  integrationManager({
    integrations,
    customCode: {
      access: { manage: ({ req }) => req.user?.role === 'admin' },
      placements: ['head', 'bodyStart', 'bodyEnd', 'embed'],
    },
  }),
]
```

| Option                     | Type                                                     | Default                             | What it does                                                                           | Validation                                              |
| -------------------------- | -------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `customCode.access.manage` | Payload access fn                                        | required                            | Who can create, edit, reorder, delete and see versions. Can run any script on the site | Function                                                |
| `customCode.access.read`   | Payload access fn                                        | user from the admin user collection | Who can see snippets in the admin and pick one in a page                               | Function                                                |
| `customCode.placements`    | array of `'head' \| 'bodyStart' \| 'bodyEnd' \| 'embed'` | required                            | The placements the site renders. The admin offers only these                           | Non-empty, known values, no repeats                     |
| `customCode.slug`          | `string`                                                 | `'custom-code'`                     | Collection slug                                                                        | `^[a-z][a-z0-9-]*$`; no other collection with that slug |

Unknown keys are rejected with the same "Did you mean" hint as the other options.

### 10.2 Collection

In `adminGroup`, labelled "Custom code". List order is run order (`orderable: true`). Versions on, 25 per snippet, no drafts. Not localized.

| Field       | Type       | Rule                                                                                                                                                    |
| ----------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`      | text       | Required. Title in lists                                                                                                                                |
| `enabled`   | checkbox   | Default on. Off: rendered nowhere                                                                                                                       |
| `placement` | select     | Required. "Head", "Start of body", "End of body", "Inside a page". The database enum always holds all four, so changing `placements` needs no migration |
| `code`      | code, HTML | Required. Description: "Visitors can see this code. Never paste a secret key here."                                                                     |

- A saved snippet cannot move between "Inside a page" and the other placements, because pages may use it. The other three are interchangeable.
- A snippet whose placement was later removed from `placements` can still be edited, reordered and turned off.
- Head code may hold only `script`, `style`, `link`, `meta` and `noscript`, with no `on...` attributes. Anything else is refused on save, because browsers end `<head>` at the first other tag and React drops `on...` attributes.

### 10.3 Site-wide snippets

From `@dsfiguer/payload-integration-manager/rsc`, in the site's root layout:

```tsx
<html>
  <head>
    <CustomCode payload={payload} placement="head" />
  </head>
  <body>
    <CustomCode payload={payload} placement="bodyStart" />
    {children}
    <CustomCode payload={payload} placement="bodyEnd" />
  </body>
</html>
```

- Async server component. Renders enabled snippets of that placement in list order. One database query per request for all placements and embeds. Reads with `overrideAccess: true`, since visitors must get the code.
- Code is parsed with `parse5` (new runtime dependency, server only). Head code becomes React elements in the pasted order; `script` and `meta http-equiv` elements carry an empty `itemprop`, which stops React moving them. Other `meta` and `link` tags may move ahead of scripts, which changes nothing. Body code is written back as balanced HTML, so an unclosed tag or comment cannot swallow the rest of the page. The few inputs that cannot be closed this way are refused on save and never rendered.
- Scripts run once per full page load, not again on in-site navigation. What they add to the page survives a `router.refresh()`.

### 10.4 Embeds inside a page

Code lives on the Custom code page. Page editors only choose a snippet, so only `access.manage` users can add scripts, and one snippet can be reused on many pages.

```ts
{ name: 'layout', type: 'blocks', blocks: [customCodeBlock()] }
```

- `customCodeBlock({ slug?, relationTo? })`, from the main entry. Defaults `'customCode'` and `'custom-code'`; `relationTo` must match `customCode.slug`. One required relationship field, `snippet`, listing only "Inside a page" snippets. Works in `blocks` fields and in Lexical's `BlocksFeature`.
- `<CustomCodeEmbed payload={payload} snippet={block.snippet} />`, from `/rsc`, takes an id or a populated snippet. Renders nothing when the snippet is off or deleted.
- On a full page load the browser runs the scripts. After in-site navigation a client component runs them again, in order, waiting for each external script that is not `async`.

### 10.5 Refresh after a save

Create, update, reorder and delete call `revalidatePath('/', 'layout')` inside Next's `after()`, so static pages rebuild once the save has committed. Outside a Next request (scripts, jobs) this is skipped; pages update at their next revalidation or build.

### 10.6 `disabled: true`

The collection and its fields stay registered; saving no longer refreshes the site. `CustomCode` and `CustomCodeEmbed` render nothing.

### 10.7 Errors

Config, each prefixed `[@dsfiguer/payload-integration-manager] `:

- `customCode.access.manage: is required. Pass a Payload access function that says who can add scripts to the site.`
- `customCode: expected an object, received <kind>. Pass { access, placements, slug } or leave it out.`
- `customCode.access: expected an object, received <kind>. Pass { manage, read }.`
- `customCode.placements: expected an array, received <kind>. List the placements your site renders: head, bodyStart, bodyEnd, embed.`
- `customCode.access.<name>: expected a function, received <kind>. Pass a Payload access function.`
- `customCode.placements: is required. List the placements your site renders: head, bodyStart, bodyEnd, embed.` (also when empty)
- `customCode.placements: unknown placement "<value>". Valid placements: head, bodyStart, bodyEnd, embed.`
- `customCode.placements: "<value>" is listed twice. List it once.`
- `customCode.slug: invalid. Use lowercase letters, digits and hyphens, starting with a letter.`
- `customCodeBlock: expected an object, received <kind>. Pass { relationTo, slug } or leave it out.`
- `customCodeBlock.relationTo: invalid. Pass the value of customCode.slug.`
- `customCodeBlock.slug: invalid. Use letters, digits and hyphens, starting with a lowercase letter.`
- `customCode.slug: a collection named "<slug>" already exists. Choose another slug.`

On save, shown on the field without the prefix:

- `Head code cannot contain <tag>. Use only script, style, link, meta and noscript, or choose a body placement.`
- `Head code cannot use the <attribute> attribute. Choose a body placement.`
- `A snippet cannot move to or from "Inside a page". Create a new snippet instead.`
- `Head code cannot contain text outside a tag. Use only script, style, link, meta and noscript, or choose a body placement.`
- `This code has a tag that never closes and would hide the rest of the page. Check that you copied all of it.`
- `The site does not render this placement.` (a new or changed placement that is not in `placements`)

Runtime, prefixed:

- `CustomCode: customCode is not set. Add it to integrationManager().` (also `CustomCodeEmbed`)
- `CustomCode: placement "<value>" is not in customCode.placements. Add it.` (`CustomCodeEmbed` checks `embed`)

### 10.8 Limits, stated in the README

- A snippet can do anything the site's own scripts can. When the admin is on the same domain, that includes acting as a logged-in admin who visits the site.
- The plugin cannot tell whether a listed placement is really in the layout.
- Not included: cookie consent, choosing pages for a site-wide snippet, CSP nonces, front ends that run apart from Payload, undoing what an embed's script did after the visitor leaves the page.
- Code that uses `document.write` or waits for the page's load event does not work after in-site navigation.

### 10.9 Checked in a prototype

Payload 3.96.0, Next 16.4.6, React 19.2.9, 2026-12-22: head, body and embed scripts ran once each on a full load; embeds ran again after in-site navigation, in order; `itemprop` kept head order; an unclosed comment did not leak; a static page showed a new snippet on the first request after the save. Older versions are covered by the compatibility run. `orderable` is marked experimental in Payload 3.49.0.
