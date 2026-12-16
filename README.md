# `@dsfiguer/payload-integration-manager`

<!-- One sentence: what the plugin does and for whom. -->

<!-- Screenshot of the admin UI, only if the plugin has one. Delete this comment otherwise. -->

## Install

```sh
pnpm add @dsfiguer/payload-integration-manager
```

## Configuration

<!-- The smallest config that works. Copy it from a tested file, do not write it by hand. -->

```ts
import { payloadIntegrationManager } from '@dsfiguer/payload-integration-manager'

export default buildConfig({
  plugins: [
    payloadIntegrationManager({
      collections: {
        posts: true,
      },
    }),
  ],
})
```

## Options

<!-- One row per option, in the order of the exported type. -->

| Option        | Type                       | Default | Description                                                                                     |
| ------------- | -------------------------- | ------- | ----------------------------------------------------------------------------------------------- |
| `collections` | `{ [slug: string]: true }` | `{}`    | Collections that get the example `addedByPlugin` field.                                         |
| `disabled`    | `boolean`                  | `false` | Turns the plugin's behaviour off. Its collections, fields and admin components stay registered. |

## Compatibility

<!-- Only Payload versions and databases that were actually run: local compat runs or CI. -->

| Payload | Database |
| ------- | -------- |

## Recipes

<!-- One heading per task, each with a short tested snippet. Remove this section if there are none. -->

## Troubleshooting

<!-- One heading per problem a user has actually hit: the symptom, then the fix. Remove this section if there are none. -->
