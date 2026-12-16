import type { Payload } from 'payload'

type FieldBase = {
  /** Text shown under the field. */
  description?: string
  /** Label in the admin. Defaults to the field key, title-cased. */
  label?: string
  /** Not enforced on save. `require()` throws when a required field has no value. */
  required?: boolean
}

export type SecretFieldDeclaration = FieldBase & { type: 'secret' }

export type TextFieldDeclaration = FieldBase & { defaultValue?: string; type: 'text' }

export type SelectFieldDeclaration = FieldBase & {
  defaultValue?: string
  options: readonly string[]
  type: 'select'
}

export type CheckboxFieldDeclaration = FieldBase & { defaultValue?: boolean; type: 'checkbox' }

export type FieldDeclaration =
  | CheckboxFieldDeclaration
  | SecretFieldDeclaration
  | SelectFieldDeclaration
  | TextFieldDeclaration

export type IntegrationDeclaration = {
  description?: string
  fields: Record<string, FieldDeclaration>
  /** Tab label. Defaults to the integration key. */
  label?: string
}

export type IntegrationsDeclaration = Record<string, IntegrationDeclaration>

type FieldValue<Field> = Field extends { options: readonly (infer Option)[]; type: 'select' }
  ? Option
  : Field extends { type: 'checkbox' }
    ? boolean
    : string

export type IntegrationValues<Fields> = {
  [Name in keyof Fields]: FieldValue<Fields[Name]> | null
}

export type RequiredIntegrationValues<Fields> = {
  [Name in keyof Fields]: Fields[Name] extends { required: true }
    ? NonNullable<FieldValue<Fields[Name]>>
    : FieldValue<Fields[Name]> | null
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

export type IntegrationValue = boolean | string | null
