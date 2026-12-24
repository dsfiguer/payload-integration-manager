import type { Payload } from 'payload'

export type FieldDeclaration = {
  /** Text shown under the field. */
  description?: string
  /**
   * Markdown notes on how to get the value. Adds a "How to get this" link under the field that opens
   * them in a pop-up. In a template literal, start the notes on a new line, so that their
   * indentation is removed. Raw HTML is shown as text. Default: none, no link.
   */
  documentation?: string
  /** Label in the admin. Defaults to the field key, title-cased. */
  label?: string
  /** Not enforced on save. `require()` throws when a required field has no value. */
  required?: boolean
  /**
   * Name of the variable in the service's documentation, such as `'STRIPE_SECRET_KEY'`. Shown next
   * to the label, so pass the name, never the value. The plugin does not read environment
   * variables. Default: none.
   */
  variable?: string
}

export type IntegrationDeclaration = {
  description?: string
  fields: Record<string, FieldDeclaration>
  /** Tab label. Defaults to the integration key. */
  label?: string
}

export type IntegrationsDeclaration = Record<string, IntegrationDeclaration>

export type IntegrationValues<Fields> = {
  [Name in keyof Fields]: string | null
}

export type RequiredIntegrationValues<Fields> = {
  [Name in keyof Fields]: Fields[Name] extends { required: true } ? string : string | null
}

export type IntegrationFields<
  Declaration extends IntegrationsDeclaration,
  Slug extends keyof Declaration,
> = Declaration[Slug]['fields']

export const INTEGRATIONS_BRAND = 'payload-integration-manager:integrations'

/** What the plugin option accepts: the result of `defineIntegrations`. */
export type IntegrationsHandle = {
  readonly brand: typeof INTEGRATIONS_BRAND
  readonly definitions: IntegrationsDeclaration
}

export type Integrations<Declaration extends IntegrationsDeclaration> = IntegrationsHandle & {
  readonly definitions: Declaration
  /** Decrypted values of one integration. Missing values are `null`. */
  get: <Slug extends keyof Declaration & string>(
    payload: Payload,
    slug: Slug,
  ) => Promise<IntegrationValues<IntegrationFields<Declaration, Slug>>>
  /** Like `get`, and throws when a field declared `required: true` has no value. */
  require: <Slug extends keyof Declaration & string>(
    payload: Payload,
    slug: Slug,
  ) => Promise<RequiredIntegrationValues<IntegrationFields<Declaration, Slug>>>
}

export type IntegrationValue = string | null
