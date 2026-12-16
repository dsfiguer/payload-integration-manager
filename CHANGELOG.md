# Changelog

## 0.1.0 - 2026-12-15

### Features

- Declare the credentials each integration needs with `defineIntegrations()`. The plugin adds one settings page with a tab per integration.
- Values are stored in the database encrypted with AES-256-GCM, using a key derived from `PAYLOAD_SECRET`. They are never sent back to the browser.
- Each key shows as saved or not set, with an Edit button that opens a field to enter a new value.
- Read values in server code with `integrations.get()` and `integrations.require()`. Reads are cached for `cacheSeconds`, and the cache clears on save.
- By default, only users from the admin user collection can open and save the page. Override with `access.read` and `access.update`.
