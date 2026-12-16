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
