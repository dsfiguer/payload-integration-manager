import type { Payload } from 'payload'

import { readIntegration, requireIntegration } from './runtime.js'
import {
  INTEGRATIONS_BRAND,
  type IntegrationFields,
  type Integrations,
  type IntegrationsDeclaration,
  type IntegrationValue,
  type IntegrationValues,
  type RequiredIntegrationValues,
} from './types.js'

// The values are built from the declaration the type is inferred from, so the assertions hold.
const asValues = <Declaration extends IntegrationsDeclaration, Slug extends keyof Declaration>(
  values: Record<string, IntegrationValue>,
): IntegrationValues<IntegrationFields<Declaration, Slug>> =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  values as IntegrationValues<IntegrationFields<Declaration, Slug>>

const asRequiredValues = <
  Declaration extends IntegrationsDeclaration,
  Slug extends keyof Declaration,
>(
  values: Record<string, IntegrationValue>,
): RequiredIntegrationValues<IntegrationFields<Declaration, Slug>> =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  values as unknown as RequiredIntegrationValues<IntegrationFields<Declaration, Slug>>

/**
 * Declares the integrations and their fields. Pass the result to `integrationManager` and call
 * `.get()` or `.require()` on it from server code.
 */
export const defineIntegrations = <const Declaration extends IntegrationsDeclaration>(
  declaration: Declaration,
): Integrations<Declaration> => ({
  brand: INTEGRATIONS_BRAND,
  definitions: declaration,
  get: async <Slug extends keyof Declaration & string>(payload: Payload, slug: Slug) =>
    asValues<Declaration, Slug>(await readIntegration(payload, declaration, slug)),
  require: async <Slug extends keyof Declaration & string>(payload: Payload, slug: Slug) =>
    asRequiredValues<Declaration, Slug>(await requireIntegration(payload, declaration, slug)),
})
