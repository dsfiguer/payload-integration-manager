# Changelog

## 0.1.0 - 2026-12-22

### Features

- Declare the credentials each integration needs with `defineIntegrations()`. The plugin adds one settings page with a tab per integration.
- Values are stored in the database encrypted with AES-256-GCM, using a key derived from `PAYLOAD_SECRET`. They are never sent back to the browser.
- Each key shows as saved or not set, with an Edit button that opens a field to enter a new value.
- Read values in server code with `integrations.get()` and `integrations.require()`. Reads are cached for `cacheSeconds`, and the cache clears on save.
- By default, only users from the admin user collection can open and save the page. Override with `access.read` and `access.update`.
- Optional Custom code page, turned on with `customCode`. Users you name in `access.manage` paste third-party code, such as an analytics tag or a chat widget, and `<CustomCode>` renders it in the head, at the start of the body or at the end of the body.
- `customCodeBlock()` lets page editors place a saved snippet inside a page without writing code. `<CustomCodeEmbed>` renders it.
- Saving a snippet refreshes statically rendered pages.
